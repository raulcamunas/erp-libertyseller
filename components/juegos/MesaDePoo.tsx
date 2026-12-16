'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, Reorder, motion, useAnimationControls } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Lock, Moon, Wind, X } from 'lucide-react'
import type { Asiento } from '@/lib/juegos/comun'
import {
  CARTAS,
  combinacion,
  esBomba,
  necesitaContra,
  nombreDe,
  PAQUETES,
  paquetesDe,
  seJuegaSola,
  TIPOS,
  textoDeJugada,
  VENTANA_MS,
  type CartaVista,
  type Jugada,
  type Paquete,
  type Suceso,
  type Tipo,
  type VistaPoo,
} from '@/lib/juegos/poo'
import { CartaPoo, DetalleDeCartaPoo } from './CartaPoo'
import { useAncho } from './efectos'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { sonar, type Sonido } from './sonidos'
import { useApaisado } from './pantalla'
import { useManoViva } from './mano'
import { useMesa } from './useMesa'

/**
 * LA MESA DEL POO FIGHTERS (las reglas en lib/juegos/poo.ts). Un tapete de azulejos de baño, tu mano en abanico (se eligen varias para las
 * parejas, tríos y cinco distintas), el mazo con su «olorómetro» (lo probable que es que la siguiente sea una bomba, con lo que sabes), el
 * montón, y las jugadas «en el aire» a las que se contesta con ¡Ocupado!. Cada cosa que pasa tiene su efecto: la Diarrea sacude la mesa y la
 * mancha, el papel te salva con su grito, la cadena hace remolino, el Apagón deja la mesa a oscuras con una linterna…
 */

const ordinal = (pos: number) => `${pos + 1}.ª`
const entre = (min: number, x: number, max: number) => Math.max(min, Math.min(max, x))
/** «Laxante» entre comillas; las combinaciones, tal cual («una pareja») */
const jugadaTexto = (j: Jugada) => (j.t === 'carta' ? `«${nombreDe(j.tipo)}»` : textoDeJugada(j))

/** Azulejos de baño */
export const TAPETE_POO =
  'linear-gradient(rgba(255,255,255,.06) 1.5px, transparent 1.5px) 0 0 / 46px 46px, linear-gradient(90deg, rgba(255,255,255,.06) 1.5px, transparent 1.5px) 0 0 / 46px 46px, radial-gradient(120% 90% at 50% 30%, #2B8597 0%, #1C5F6E 48%, #0D3039 100%)'

/** Mandar una jugada; `prever` la enseña al momento (se deshace sola si el servidor dice que no) */
type Hacer = (c: Record<string, unknown>, prever?: (v: VistaPoo) => VistaPoo) => Promise<boolean>

// ─── Las expansiones elegidas (se recuerdan) ────────────────────────────────────────────────────────────────────────

const CLAVE_PAQUETES = 'juegos:poo:paquetes'
const CARTA_DEL_PAQUETE: Record<Paquete, Tipo> = { retortijones: 'retortijon', panales: 'panal', pedos: 'gemelos' }

function usePaquetesElegidos() {
  const [elegidos, setElegidos] = useState<Paquete[]>([])
  useEffect(() => {
    try {
      setElegidos(paquetesDe(JSON.parse(localStorage.getItem(CLAVE_PAQUETES) ?? '[]')))
    } catch {
      /* sin preferencia guardada */
    }
  }, [])
  const elegir = (x: Paquete[]) => {
    setElegidos(x)
    localStorage.setItem(CLAVE_PAQUETES, JSON.stringify(x))
  }
  return { elegidos, elegir, poner: setElegidos }
}

const nombresDePaquetes = (x: readonly Paquete[]) => (x.length ? x.map((id) => PAQUETES.find((p) => p.id === id)?.nombre ?? id).join(' · ') : 'Sin expansiones')

function SelectorDePaquetes({ valor, onCambiar, titulo = 'Expansiones', compacto: pedido }: { valor: Paquete[]; onCambiar: (x: Paquete[]) => void; titulo?: string; compacto?: boolean }) {
  const ap = useApaisado()
  const compacto = pedido || ap.si
  const todas = PAQUETES.map((p) => p.id)
  const alternar = (id: Paquete) => onCambiar(valor.includes(id) ? valor.filter((x) => x !== id) : todas.filter((x) => x === id || valor.includes(x)))
  return (
    <div className="flex w-full max-w-lg flex-col gap-2 px-1">
      <div className="flex items-center justify-between gap-2 text-[11px] text-white/70">
        <span className="font-semibold uppercase tracking-wide">{titulo}</span>
        <div className="flex gap-1">
          <button type="button" onClick={() => onCambiar([])} className={`rounded-full px-2 py-0.5 ${valor.length === 0 ? 'bg-white/90 text-black' : 'bg-white/10 hover:bg-white/20'}`}>
            Ninguna
          </button>
          <button type="button" onClick={() => onCambiar(todas)} className={`rounded-full px-2 py-0.5 ${valor.length === todas.length ? 'bg-white/90 text-black' : 'bg-white/10 hover:bg-white/20'}`}>
            Todas
          </button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {PAQUETES.map((pq) => {
          const si = valor.includes(pq.id)
          return (
            <motion.button
              key={pq.id}
              type="button"
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => alternar(pq.id)}
              aria-pressed={si}
              className={`relative flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-colors ${si ? 'border-amber-300/80 bg-amber-300/15 shadow-[0_0_18px_rgba(252,211,77,.18)]' : 'border-white/15 bg-black/20'}`}
            >
              <motion.div animate={{ rotate: si ? -6 : 0, scale: si ? 1.05 : 0.92, opacity: si ? 1 : 0.55 }} transition={{ type: 'spring', stiffness: 300, damping: 16 }}>
                <CartaPoo t={CARTA_DEL_PAQUETE[pq.id]} ancho={compacto ? 30 : 44} />
              </motion.div>
              <span className={`text-xs font-bold ${si ? 'text-white' : 'text-white/60'}`}>{pq.nombre}</span>
              {!compacto && <span className="hidden text-[10px] leading-tight text-white/55 sm:block">{pq.texto}</span>}
              <span className={`absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full ${si ? 'bg-amber-300 text-black' : 'bg-white/10 text-transparent'}`}>
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

// ─── La mesa ────────────────────────────────────────────────────────────────────────────────────────────────────────

export function MesaDePoo() {
  const mesa = useMesa<VistaPoo>('poo')
  const { elegidos, elegir, poner } = usePaquetesElegidos()
  const nombres = (mesa.e?.nombres ?? ['', '']) as readonly string[]
  // «Otra partida» repite las expansiones de la que se acaba de jugar (se pueden cambiar en el final)
  const partida = mesa.e?.partida
  const idPartida = partida?.id
  const suyas = partida?.paquetes.join(',')
  useEffect(() => {
    if (suyas !== undefined) poner(paquetesDe(suyas ? suyas.split(',') : []))
  }, [idPartida, suyas]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <MarcoDeJuego
      juego="poo"
      mesa={mesa}
      tapete={TAPETE_POO}
      alto={600}
      reglas={<ReglasDelPoo />}
      portada={<Portada />}
      // A más de dos, el que se rinde se levanta y los demás siguen; si ya estás fuera, no hay de qué rendirse
      rendirse={
        partida && partida.fuera[partida.yo] && partida.ganador === null
          ? null
          : { etiqueta: 'Rendirse', confirmar: partida && partida.vivos.length > 2 ? '¿Seguro? Pierdes y los demás siguen' : '¿Seguro? Cuenta como perdida' }
      }
      opcionesNueva={{ paquetes: elegidos }}
      empezar={(nueva, enviando) => (
        <div className="flex w-full flex-col items-center gap-4">
          <SelectorDePaquetes valor={elegidos} onCambiar={elegir} />
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            disabled={enviando}
            onClick={() => nueva({ paquetes: elegidos })}
            className="rounded-xl bg-[var(--ls-acc)] px-6 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-90 disabled:opacity-50"
          >
            {elegidos.length ? `Empezar con ${elegidos.length === 3 ? 'todas' : elegidos.length === 1 ? '1 expansión' : '2 expansiones'}` : 'Empezar'}
          </motion.button>
        </div>
      )}
      finalExtra={(p) => (
        <div className="flex w-full flex-col items-center gap-3">
          {p.otros
            .filter((o) => o.mano.length > 0)
            .map((o) => (
              <div key={o.a} className="flex flex-col items-center gap-1.5">
                <div className="text-xs text-white/60">Lo que tenía {nombres[o.a]}</div>
                <div className="flex flex-wrap justify-center -space-x-3">
                  {o.mano.map((c, i) => (
                    <motion.div key={c.id} initial={{ y: 20, opacity: 0, rotate: 0 }} animate={{ y: 0, opacity: 1, rotate: (i - (o.mano.length - 1) / 2) * 4 }} transition={{ delay: 0.3 + i * 0.05 }}>
                      <CartaPoo t={c.t} ancho={p.otros.length > 1 ? 30 : 38} />
                    </motion.div>
                  ))}
                </div>
              </div>
            ))}
          <div className="text-center text-[11px] text-white/50">
            Papeles gastados: tú {p.salvadas[p.yo]}
            {p.otros.map((o) => ` · ${nombres[o.a]} ${o.salvadas}`).join('')} · {nombresDePaquetes(p.paquetes)}
          </div>
          <SelectorDePaquetes valor={elegidos} onCambiar={elegir} titulo="Para la siguiente" compacto />
        </div>
      )}
    >
      {(p) => <Tapete p={p} nombres={nombres} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function Portada() {
  const cartas: Tipo[] = ['diarrea', 'ocupado', 'papel', 'laxante', 'rockera']
  return (
    <div className="relative flex flex-col items-center gap-3">
      <div className="flex -space-x-7 sm:-space-x-6">
        {cartas.map((t, i) => (
          <motion.div
            key={t}
            initial={{ rotate: 0, y: 50, opacity: 0 }}
            animate={{ rotate: (i - 2) * 9, y: Math.abs(i - 2) * 8, opacity: 1 }}
            whileHover={{ y: -16, rotate: 0, scale: 1.08, zIndex: 10 }}
            transition={{ delay: i * 0.08, type: 'spring', stiffness: 200, damping: 14 }}
            style={{ zIndex: i === 2 ? 5 : 1 }}
          >
            <CartaPoo t={t} ancho={74} />
          </motion.div>
        ))}
      </div>
      <div className="relative">
        <motion.div
          animate={{ scale: [1, 1.06, 1], rotate: [-2, 2, -2] }}
          transition={{ repeat: Infinity, duration: 2.2 }}
          className="text-4xl font-black tracking-tight sm:text-5xl"
          style={{ color: '#9A5B26', WebkitTextStroke: '1.5px #FDE68A', textShadow: '0 5px 0 rgba(40,20,5,.55)' }}
        >
          POO FIGHTERS
        </motion.div>
        <Mosca x={[-30, 40, 120, 60, -30]} y={[-10, -30, -8, 12, -10]} duracion={3.4} />
        <Mosca x={[220, 150, 90, 170, 220]} y={[10, -22, 4, 18, 10]} duracion={2.8} />
      </div>
    </div>
  )
}

function Mosca({ x, y, duracion }: { x: number[]; y: number[]; duracion: number }) {
  return (
    <motion.svg viewBox="0 0 20 14" className="pointer-events-none absolute left-0 top-0 h-3.5 w-5" animate={{ x, y }} transition={{ repeat: Infinity, duration: duracion, ease: 'easeInOut' }} aria-hidden>
      <motion.ellipse cx="7" cy="4" rx="5" ry="3" fill="rgba(224,242,254,.75)" animate={{ ry: [3, 1, 3] }} transition={{ repeat: Infinity, duration: 0.08 }} />
      <motion.ellipse cx="13" cy="4" rx="5" ry="3" fill="rgba(224,242,254,.75)" animate={{ ry: [1, 3, 1] }} transition={{ repeat: Infinity, duration: 0.08 }} />
      <ellipse cx="10" cy="9" rx="4" ry="3.5" fill="#111" />
    </motion.svg>
  )
}

function ReglasDelPoo() {
  return (
    <>
      <p>
        <b>Que no te salga la Diarrea.</b> Cada uno empieza con 7 cartas y un <b>papel higiénico</b>. En tu turno echas las cartas que quieras (o ninguna) y acabas <b>robando una</b>. Si te sale la{' '}
        <b>Diarrea</b> y tienes papel, lo gastas y la escondes en el mazo donde quieras; si no, pierdes.
      </p>
      <p>
        <b>Laxante</b>: acabas sin robar y el siguiente juega dos turnos. <b>Aguantarse</b>: acabas sin robar. <b>Olfatear</b>: ves las 3 de arriba. <b>Tirar de la cadena</b>: barajas.{' '}
        <b>¿Me pasas papel?</b>: un rival te da la carta que él quiera. Las <b>cacas</b> van en pareja (le robas una al azar) o en trío (le pides la que quieras). <b>Cinco distintas</b>: coges la
        que quieras del montón.
      </p>
      <p>
        <b>¡Ocupado!</b> corta cualquier jugada, aunque no sea tu turno (y otro ¡Ocupado! la vuelve a poner en pie). Cuando el otro juega contra ti te pregunta; cuando juega para él, tienes unos
        segundos para cortarle.
      </p>
      <p>
        <b>Expansiones</b> (se eligen al empezar): <b>Retortijones</b> (el Retortijón vuelve al mazo boca arriba la primera vez; la segunda, pierdes), <b>Pañales</b> (el Pañal te deja guardarte una
        Diarrea, Apagón, Manchar, Bomba fétida… y una Diarrea más) y <b>Pedos</b> (Pedos gemelos, Echar tierra, Atracón, Cena de Navidad, Chivatazo, Me lo pido y la Cola ¡ya!).
      </p>
      <p>
        <b>De 2 a 5.</b> A más de dos, lo que va contra alguien (parejas, tríos, ¿Me pasas papel?, Manchar, Apagón…) se lo echas a quien elijas; el Laxante, al siguiente; Todo al váter y la
        Cena, a todos. Hay una Diarrea menos que jugadores. Al que le sale sin papel se queda fuera (y la Diarrea con él) y la partida sigue: gana el último que queda limpio.
      </p>
    </>
  )
}

// ─── Lo que pasa, contado y con su efecto ───────────────────────────────────────────────────────────────────────────

function textoDeSuceso(s: Suceso, yo: Asiento, nombres: readonly string[]): string {
  const soy = s.j === yo
  const n = nombres[s.j]
  const varios = nombres.length > 2
  // Contra quién iba (a dos, el otro; a más, si no va contra nadie, a todos)
  const contra = s.a ?? (varios ? null : 1 - s.j)
  const no = contra !== null ? nombres[contra] : 'los demás'
  const aMi = contra === yo
  const x = s.carta ? nombreDe(s.carta) : null
  switch (s.que) {
    case 'juega':
      if (!s.jugada) return ''
      if (soy) return `Echas ${jugadaTexto(s.jugada)}${varios && s.a !== undefined ? ` a ${no}` : ''}`
      if (varios && s.a !== undefined) return s.a === yo ? `${n} te echa ${jugadaTexto(s.jugada)}` : `${n} le echa ${jugadaTexto(s.jugada)} a ${no}`
      return `${n} echa ${jugadaTexto(s.jugada)}`
    case 'ocupado':
      return soy ? 'Dices ¡Ocupado!' : `${n} dice ¡Ocupado!`
    case 'anulada':
      return s.jugada ? (soy ? `Te cortan ${jugadaTexto(s.jugada)}` : `A ${n} le cortan ${jugadaTexto(s.jugada)}`) : ''
    case 'hecho': {
      if (!s.jugada || s.jugada.t !== 'carta') return ''
      const t = s.jugada.tipo
      // Lo que lee el que la echa, aquel contra quien va y (a más de dos) los demás
      const textos: Partial<Record<Tipo, [string, string, string?]>> = {
        laxante: [`Laxante: ${no} juega doble`, `Laxante de ${n}: juegas doble`, `Laxante de ${n}: ${no} juega doble`],
        aguantarse: ['Te aguantas: pasas sin robar', `${n} se aguanta y pasa sin robar`],
        olfatear: ['Hueles las 3 de arriba', `${n} huele las 3 de arriba`],
        cadena: ['Tiras de la cadena: mazo barajado', `${n} tira de la cadena: mazo barajado`],
        pasame: [`Le pides papel a ${no}`, `${n} te pide papel`, `${n} le pide papel a ${no}`],
        desatascador: ['Desatascas: robas la de abajo', `${n} desatasca: roba la de abajo`],
        cola: ['Miras las 3 de arriba', `${n} mira las 3 de arriba`],
        colaya: ['¡Cola ya! Miras las 3 de arriba', `¡Cola ya! ${n} mira las 3 de arriba`],
        chivatazo: [`Miras las 3 de arriba y se las enseñas a ${varios ? 'todos' : no}`, `${n} mira las 3 de arriba y ${varios ? 'os' : 'te'} las enseña`],
        estrenimiento: ['Estreñimiento: te saltas tus turnos', `${n} se salta sus turnos`],
        rollo: ['Das la vuelta al rollo: la de arriba pasa abajo', `${n} da la vuelta al rollo`],
        vater: ['Todo al váter: cada uno tira una', `${n}: ¡todo al váter! Cada uno tira una`],
        fetida: ['Bomba fétida: todas las bombas arriba', `${n}: bomba fétida, todas las bombas arriba`],
        manchar: [`Manchas una carta de ${no}`, `${n} te mancha una carta`, `${n} le mancha una carta a ${no}`],
        apagon: [`Apagón: ${no} jugará a oscuras`, `Apagón de ${n}: tu turno, a oscuras`, `Apagón de ${n}: ${no} jugará a oscuras`],
        gemelos: [`Pedos gemelos a ${no}…`, `${n} te echa Pedos gemelos…`, `${n} le echa Pedos gemelos a ${no}…`],
        tierra: ['Echas tierra a la de arriba', `${n} echa tierra a la de arriba`],
        atracon: ['Atracón: juegas 3 turnos', `${n} se da un atracón: 3 turnos`],
        cena: ['Cena de Navidad: cada uno pone una encima', `${n} monta la Cena de Navidad`],
        melopido: [`Te pides la próxima carta de ${no}`, `${n} se pide tu próxima carta`, `${n} se pide la próxima carta de ${no}`],
      }
      const tres = textos[t]
      return tres ? (soy ? tres[0] : !aMi && tres[2] ? tres[2] : tres[1]) : soy ? `Sale tu «${nombreDe(t)}»` : `Sale «${nombreDe(t)}» de ${n}`
    }
    case 'roba':
      return soy ? `Robas${x ? ` ${x}` : ''}${s.abajo ? ' (de abajo)' : ''}` : `${n} roba${s.abajo ? ' la de abajo' : ''}`
    case 'diarrea':
      return soy ? '¡Te sale la Diarrea!' : `¡A ${n} le sale la Diarrea!`
    case 'salva':
      return soy ? 'Gastas papel: te salvas' : `${n} gasta papel y se salva`
    case 'guarda':
      return soy ? 'Te la guardas en el pañal' : `${n} se la guarda en el pañal`
    case 'escapa':
      return soy ? 'Se te escapa la Diarrea del pañal: gastas papel' : `A ${n} se le escapa la Diarrea: gasta papel`
    case 'esconde':
      if (s.carta === 'diarrea') return soy ? 'Escondes la Diarrea en el mazo' : `${n} esconde la Diarrea en el mazo`
      if (s.carta === 'retortijon') return `El Retortijón vuelve al mazo boca arriba${s.pos !== undefined ? ` (la ${ordinal(s.pos)})` : ''}`
      return soy ? `Entierras la de arriba${s.pos !== undefined ? ` en la ${ordinal(s.pos)}` : ''}` : `${n} la entierra${s.pos !== undefined ? ` en la ${ordinal(s.pos)}` : ''}`
    case 'retortijon':
      return soy ? '¡Te da un Retortijón!' : `¡A ${n} le da un Retortijón!`
    case 'roba-de': {
      const quien = s.a ?? s.j
      const de = s.de ?? (varios ? null : 1 - quien)
      if (quien === yo) return `Te llevas ${x ?? 'una carta'}${de !== null ? ` de ${nombres[de]}` : ''}`
      if (de === yo) return `${nombres[quien]} se lleva ${x ? `tu ${x}` : 'una carta tuya'}`
      return `${nombres[quien]} se lleva una carta${de !== null ? ` de ${nombres[de]}` : ''}`
    }
    case 'da':
      if (soy) return `Le das ${x ?? 'una carta'}${varios && s.a !== undefined ? ` a ${nombres[s.a]}` : ''}`
      return s.a === yo || s.a === undefined ? `${n} te da ${x ?? 'una carta'}` : `${n} le da una carta a ${nombres[s.a]}`
    case 'pide-nada':
      return soy ? 'No había nada que llevarse' : `${n} se queda sin nada`
    case 'plof':
      return `${soy ? 'A oscuras' : `${n} a oscuras`}: ${x ?? 'una carta'}${s.carta === 'diarrea' ? ', a la vista' : ' al montón. ¡Plof!'}`
    case 'ordena':
      return soy ? 'Las dejas a tu gusto' : `${n} las deja a su gusto`
    case 'tira':
      return soy ? `Pones ${x ?? 'una carta'}` : `${n} pone una carta`
    case 'rebusca':
      return soy ? `Rescatas ${x ?? 'una carta'} del montón` : `${n} rescata ${x ?? 'una carta'} del montón`
    case 'gemelo':
      return soy ? '¡Tenías el otro Pedo gemelo!' : `¡${n} tenía el otro Pedo gemelo!`
    case 'pierde':
      return soy ? (varios ? 'Te lo has hecho encima: estás fuera' : 'Te lo has hecho encima') : `${n} se lo ha hecho encima`
    case 'se-va':
      return soy ? 'Te levantas de la mesa' : `${n} se levanta de la mesa`
    default:
      return ''
  }
}

interface Grito {
  k: number
  texto: string
  sub: string
  color: string
  borde: string
}
interface Revelada {
  k: number
  titulo: string
  cartas: Tipo[]
}
interface Salpicon {
  k: number
  x: number
  y: number
  s: number
  r: number
}
type Destello = 'rayo' | 'apagon' | 'fetida' | 'cadena'

/** Lo que dispara cada suceso: sonido, grito, carta enseñada, sacudida, manchas o destello */
function efectoDe(
  s: Suceso,
  p: VistaPoo,
  nombres: readonly string[],
  registro: Suceso[],
): { sonido?: Sonido; grito?: Omit<Grito, 'k'>; revela?: Omit<Revelada, 'k'>; sacude?: boolean; manchas?: number; destello?: Destello } {
  const yo = p.yo
  const soy = s.j === yo
  const n = nombres[s.j]
  const varios = nombres.length > 2
  const contra = s.a ?? (varios ? null : 1 - s.j)
  const no = contra !== null ? nombres[contra] : 'los demás'
  const aMi = contra === yo
  switch (s.que) {
    case 'juega':
      return { sonido: 'carta' }
    case 'ocupado':
      return { sonido: 'puerta', grito: { texto: '¡OCUPADO!', sub: soy ? 'Le cierras la puerta' : varios ? `${n} cierra la puerta` : `${n} te cierra la puerta`, color: '#EF4444', borde: '#FFFFFF' } }
    case 'anulada':
      return { sonido: 'plof', grito: { texto: '¡CORTADA!', sub: soy ? 'Te quedas con las ganas' : `${n} se queda con las ganas`, color: '#E5E7EB', borde: '#1F2937' } }
    case 'hecho': {
      if (!s.jugada || s.jugada.t !== 'carta') return {}
      const t = s.jugada.tipo
      if (t === 'laxante') return { sonido: 'pedo', grito: { texto: '¡LAXANTE!', sub: aMi ? 'Te toca jugar doble' : `${no} juega doble`, color: '#FB923C', borde: '#FFFFFF' } }
      if (t === 'cadena') return { sonido: 'cadena', destello: 'cadena' }
      if (t === 'vater') return { sonido: 'cadena', destello: 'cadena' }
      if (t === 'fetida') return { sonido: 'pedo', destello: 'fetida', grito: { texto: '¡BOMBA FÉTIDA!', sub: 'Todas las bombas, arriba del mazo', color: '#A3E635', borde: '#1A2E05' } }
      if (t === 'apagon') return { sonido: 'plof', destello: 'apagon', grito: { texto: '¡APAGÓN!', sub: aMi ? 'Tu próximo turno, a oscuras' : `${no} jugará a oscuras`, color: '#CBD5E1', borde: '#0F172A' } }
      if (t === 'atracon') return { sonido: 'comer', grito: { texto: '¡ATRACÓN!', sub: soy ? 'Juegas 3 turnos seguidos' : `${n} juega 3 turnos seguidos`, color: '#FDE047', borde: '#7C2D12' } }
      if (t === 'melopido') return { sonido: 'ficha', grito: { texto: '¡ME LO PIDO!', sub: soy ? `La próxima de ${no} es para ti` : aMi ? `Tu próxima carta es para ${n}` : `La próxima de ${no} es para ${n}`, color: '#FDE047', borde: '#9A3412' } }
      if (t === 'estrenimiento') return { sonido: 'pedo', grito: { texto: '¡ESTREÑIDO!', sub: soy ? 'Te saltas tus turnos' : `${n} se salta sus turnos`, color: '#D6D3D1', borde: '#292524' } }
      if (t === 'manchar') return { sonido: 'plof', manchas: 3 }
      if (t === 'aguantarse') return { sonido: 'pedo' }
      if (t === 'olfatear' && soy) {
        const arriba = [...p.conocidas].filter((k) => k.pos < 3).sort((a, b) => a.pos - b.pos)
        return { sonido: 'carta', revela: arriba.length ? { titulo: 'Hueles las de arriba', cartas: arriba.map((k) => k.t) } : undefined }
      }
      return { sonido: 'carta' }
    }
    case 'ordena': {
      if (soy) return { sonido: 'carta' }
      // Si era un Chivatazo, te las enseña
      const antes = [...registro].reverse().find((x) => x.n < s.n && x.que === 'hecho')
      if (antes?.jugada?.t === 'carta' && antes.jugada.tipo === 'chivatazo') {
        const arriba = [...p.conocidas].filter((k) => k.pos < 3).sort((a, b) => a.pos - b.pos)
        if (arriba.length) return { sonido: 'carta', revela: { titulo: `${n} te enseña las de arriba`, cartas: arriba.map((k) => k.t) } }
      }
      return { sonido: 'carta' }
    }
    case 'roba':
      return soy && s.carta ? { sonido: 'carta', revela: { titulo: s.abajo ? 'Robas la de abajo' : 'Robas', cartas: [s.carta] } } : { sonido: 'carta' }
    case 'diarrea':
      return { sonido: 'diarrea', sacude: true, manchas: 7, grito: { texto: '¡DIARREA!', sub: soy ? '¡Te ha salido a ti!' : `¡A ${n}!`, color: '#8B5A2B', borde: '#FDE68A' } }
    case 'salva':
      return { sonido: 'papel', grito: { texto: '¡SALVADO!', sub: soy ? 'El papel te salva' : `El papel salva a ${n}`, color: '#38BDF8', borde: '#FFFFFF' } }
    case 'guarda':
      return { sonido: 'plof', grito: { texto: '¡AL PAÑAL!', sub: soy ? 'Te la guardas… y apesta' : `${n} se la guarda… y apesta`, color: '#F9A8D4', borde: '#831843' } }
    case 'escapa':
      return { sonido: 'diarrea', sacude: true, manchas: 4, grito: { texto: '¡SE ESCAPA!', sub: soy ? 'Sin pañal: gastas papel' : `${n} gasta papel`, color: '#8B5A2B', borde: '#FDE68A' } }
    case 'esconde':
      return { sonido: 'barajar' }
    case 'retortijon':
      return { sonido: 'jaque', destello: 'rayo', sacude: true, grito: { texto: '¡RETORTIJÓN!', sub: 'Vuelve al mazo boca arriba: la próxima vez, pierde', color: '#C084FC', borde: '#FFFFFF' } }
    case 'roba-de': {
      const quien = s.a ?? s.j
      if (!s.carta) return { sonido: 'comer' }
      const de = s.de ?? (varios ? null : 1 - quien)
      return { sonido: 'comer', revela: { titulo: quien === yo ? `Te llevas${de !== null ? ` de ${nombres[de]}` : ''}` : `${nombres[quien]} se lleva`, cartas: [s.carta] } }
    }
    case 'da':
      return s.a === yo && s.carta ? { sonido: 'carta', revela: { titulo: `${n} te da`, cartas: [s.carta] } } : { sonido: 'carta' }
    case 'pide-nada':
      return { sonido: 'plof', grito: { texto: '¡NADA!', sub: soy ? 'No había nada que llevarse' : `${n} se queda sin nada`, color: '#E5E7EB', borde: '#1F2937' } }
    case 'plof':
      return { sonido: 'plof', grito: { texto: '¡PLOF!', sub: `A oscuras: ${s.carta ? nombreDe(s.carta) : 'una carta'}`, color: '#FDE68A', borde: '#7C2D12' } }
    case 'tira':
      return { sonido: 'carta' }
    case 'rebusca':
      return soy && s.carta ? { sonido: 'carta', revela: { titulo: 'Rescatas del montón', cartas: [s.carta] } } : { sonido: 'carta' }
    case 'gemelo':
      return { sonido: 'pedo', destello: 'fetida', grito: { texto: '¡PEDO GEMELO!', sub: soy ? 'Tenías el otro…' : `${n} tenía el otro…`, color: '#A3E635', borde: '#1A2E05' } }
    case 'pierde':
      return { sonido: 'diarrea', sacude: true, manchas: 10 }
    case 'se-va':
      return { sonido: 'puerta' }
    default:
      return {}
  }
}

// ─── El tapete ──────────────────────────────────────────────────────────────────────────────────────────────────────

function Tapete({ p, nombres, enviando, hacer }: { p: VistaPoo; nombres: readonly string[]; enviando: boolean; hacer: Hacer }) {
  const caja = useRef<HTMLDivElement>(null)
  const anchoMedido = useAncho(caja)
  // En el móvil tumbado (pantalla.tsx): el escenario mide ~378 de alto y a la derecha va una columna con los botones
  const ap = useApaisado()
  const q = (n: number) => Math.round(n * Math.min(1.2, ap.alto / 378))
  const columna = q(178)
  const ancho = ap.si ? ap.ancho - columna - 12 : anchoMedido
  const yo = p.yo
  const f = p.fase
  const acabada = p.ganador !== null
  // A dos, «el otro»; a más, una fila con los demás
  const varios = p.otros.length > 1
  const el = p.otros[0]?.a ?? p.siguiente

  // Tamaños: la mano en abanico cabe en el ancho
  const w = ap.si ? q(64) : entre(56, Math.floor(ancho * 0.13), 100)
  const centro = ap.si ? q(58) : entre(60, Math.floor(ancho * 0.105), 92)
  const wSuyo = ap.si ? q(38) : Math.round(w * 0.6)
  const paso = (n: number, ww: number, max: number) => (n <= 1 ? 0 : Math.min(ww * 0.82, (Math.min(ancho, max) - ww - 8) / (n - 1)))
  const pasoMio = paso(p.miMano.length, w, 820)
  const pasoSuyo = paso(p.suMano.length, wSuyo, 640) * 0.75

  // ── Las cartas elegidas ──
  const [sel, setSel] = useState<number[]>([])
  const [pidiendo, setPidiendo] = useState(false)
  // A más de dos: contra quién (se elige antes que la carta del trío)
  const [eligiendo, setEligiendo] = useState(false)
  const [contra, setContra] = useState<Asiento | null>(null)
  useEffect(() => {
    setSel((s) => {
      const quedan = p.puedoJugar ? s.filter((id) => p.miMano.some((c) => c.id === id)) : []
      return quedan.length === s.length ? s : quedan
    })
  }, [p.miMano, p.puedoJugar])
  useEffect(() => setSel([]), [p.turno, p.aCiegas])
  const fueraDeTurno = p.turno !== yo
  const puedeElegir = (c: CartaVista) => p.puedoJugar && !enviando && (!fueraDeTurno || c.t === 'colaya')
  const pulsar = (c: CartaVista) => {
    if (!puedeElegir(c)) return
    sonar('ficha')
    setSel((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : p.aCiegas || fueraDeTurno ? [c.id] : [...s, c.id]))
  }
  const elegidas = sel.map((id) => p.miMano.find((c) => c.id === id)).filter((c): c is CartaVista => Boolean(c))
  const accion = useMemo(() => accionDe(elegidas, p.aCiegas), [elegidas, p.aCiegas])
  const necesita = accion?.jugada ? necesitaContra(accion.jugada) : false
  const jugar = (pide?: Tipo, a?: Asiento) => {
    if (!accion?.ok) return
    let quien: Asiento | undefined = a ?? contra ?? undefined
    // A oscuras no se elige (no sabes qué echas): va al siguiente
    if (necesita && quien === undefined && !p.aCiegas) {
      if (p.objetivos.length > 1) return setEligiendo(true)
      quien = p.objetivos[0]
    }
    setEligiendo(false)
    if (accion.trio && !pide) {
      setContra(quien ?? null)
      return setPidiendo(true)
    }
    setPidiendo(false)
    setContra(null)
    const ids = sel
    // Las cartas salen de la mano al momento; lo demás llega del servidor
    void hacer({ accion: 'jugar', ids, ...(pide ? { pide } : {}), ...(quien !== undefined ? { a: quien } : {}) }, (v) => ({ ...v, miMano: v.miMano.filter((c) => !ids.includes(c.id)) })).then(
      (ok) => ok && setSel([]),
    )
  }
  const cancelarJugada = () => {
    setEligiendo(false)
    setPidiendo(false)
    setContra(null)
  }
  const robar = () => {
    if (!p.puedoRobar || enviando) return
    setSel([])
    void hacer({ accion: 'robar' }, (v) => ({ ...v, puedoRobar: false, puedoJugar: false }))
  }

  // ── «¿Qué hace esta carta?»: tocar una que no se puede elegir (o mantener pulsada cualquiera) la enseña en grande, con lo que hace ──
  const [detalle, setDetalle] = useState<Tipo | null>(null)
  // Al mantener pulsado con el dedo, el detalle sale debajo del dedo: el «clic» de levantarlo no lo cierra
  const abiertoEn = useRef(0)
  const ver = (t: Tipo | null) => {
    if (!t) return
    abiertoEn.current = performance.now()
    setDetalle(t)
  }
  const cerrarDetalle = () => {
    if (performance.now() - abiertoEn.current > 450) setDetalle(null)
  }
  const mano = useManoViva({ alMantener: (i) => ver(p.miMano[i]?.t ?? null) })

  // ── Los efectos de lo que va pasando ──
  const sacudida = useAnimationControls()
  const [gritos, setGritos] = useState<Grito[]>([])
  const [revelada, setRevelada] = useState<Revelada | null>(null)
  const [salpicones, setSalpicones] = useState<Salpicon[]>([])
  const [destello, setDestello] = useState<{ k: number; t: Destello } | null>(null)
  const visto = useRef<{ id: string; n: number } | null>(null)
  const temporizadores = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), [])
  useEffect(() => {
    const ultimo = p.registro.length ? p.registro[p.registro.length - 1].n : 0
    const antes = visto.current
    visto.current = { id: p.id, n: ultimo }
    // Al entrar (o en una partida nueva) no se repite lo que ya pasó
    if (!antes || antes.id !== p.id) return
    const nuevos = p.registro.filter((s) => s.n > antes.n)
    let espera = 0
    for (const s of nuevos) {
      const ef = efectoDe(s, p, nombres, p.registro)
      const t = setTimeout(() => {
        if (ef.sonido) sonar(ef.sonido)
        if (ef.sacude) void sacudida.start({ x: [0, -12, 11, -9, 7, -4, 2, 0], y: [0, 4, -3, 2, -1, 0, 0, 0], transition: { duration: 0.55 } })
        if (ef.manchas) {
          const nuevas = Array.from({ length: ef.manchas }, (_, i) => ({ k: Date.now() + i + Math.random(), x: 5 + Math.random() * 90, y: 8 + Math.random() * 80, s: 0.6 + Math.random() * 0.9, r: Math.random() * 360 }))
          setSalpicones((a) => [...a, ...nuevas])
          temporizadores.current.push(setTimeout(() => setSalpicones((a) => a.filter((m) => !nuevas.includes(m))), 2200))
        }
        if (ef.destello) setDestello({ k: Date.now(), t: ef.destello })
        if (ef.grito) setGritos((g) => [...g, { ...ef.grito!, k: Date.now() + Math.random() }])
        if (ef.revela) setRevelada({ ...ef.revela, k: Date.now() })
      }, espera)
      temporizadores.current.push(t)
      espera += ef.grito || ef.revela ? 650 : 160
    }
  }, [p.registro]) // eslint-disable-line react-hooks/exhaustive-deps
  // Un grito detrás de otro
  useEffect(() => {
    if (!gritos.length) return
    const t = setTimeout(() => setGritos((g) => g.slice(1)), gritos.length > 1 ? 950 : 1500)
    return () => clearTimeout(t)
  }, [gritos])
  useEffect(() => {
    if (!revelada) return
    const t = setTimeout(() => setRevelada(null), 1700)
    return () => clearTimeout(t)
  }, [revelada])
  useEffect(() => {
    if (!destello) return
    const t = setTimeout(() => setDestello(null), 1900)
    return () => clearTimeout(t)
  }, [destello])

  // ── El mazo: lo que sabes y el «olorómetro» ──
  const conocidas = [...p.conocidas].sort((a, b) => a.pos - b.pos)
  const arriba = conocidas.find((k) => k.pos === 0)
  const bombasSabidas = conocidas.filter((k) => esBomba(k.t)).length
  const desconocidas = p.enMazo - conocidas.length
  const riesgo = !p.enMazo ? 0 : arriba ? (esBomba(arriba.t) ? 1 : 0) : desconocidas > 0 ? Math.max(0, p.bombasEnMazo - bombasSabidas) / desconocidas : 0

  // ── El montón: lo que está «en el aire» se enseña aparte ──
  const enElAire = f.t === 'aire' ? f.tipos.length + f.ocupados.length : 0
  const montonIds = p.descarteIds.slice(0, p.descarteIds.length - enElAire)
  const montonTipos = p.descarte.slice(0, p.descarte.length - enElAire)
  const ultimo = p.registro[p.registro.length - 1]
  const desdeArriba = ultimo ? ultimo.j !== yo : true

  const feed = p.registro.slice(-3).map((s) => ({ n: s.n, texto: textoDeSuceso(s, yo, nombres) })).filter((x) => x.texto)

  const queHacer = acabada
    ? ''
    : p.fuera[yo]
      ? 'Estás fuera: la partida sigue sin ti'
      : f.t === 'juega'
        ? p.turno === yo
          ? p.aCiegas
            ? 'A oscuras: echa una carta (la que te toque) o roba'
            : p.turnos > 1
              ? `Te toca (${p.turnos} turnos): echa cartas o roba`
              : 'Te toca: echa cartas o roba'
          : `Le toca a ${nombres[p.turno]}${p.turnos > 1 ? ` (${p.turnos} turnos)` : ''}`
        : f.t === 'explota' && f.j !== yo
          ? `${nombres[f.j]} decide qué hacer con la Diarrea…`
          : f.t === 'colocar' && f.j !== yo
            ? `${nombres[f.j]} esconde ${f.que === 'diarrea' ? 'la Diarrea' : f.que === 'retortijon' ? 'el Retortijón' : 'la carta enterrada'} en el mazo…`
            : f.t === 'ordenar' && f.j !== yo
              ? `${nombres[f.j]} ordena las de arriba…`
              : f.t === 'dar' && f.de !== yo
                ? `${nombres[f.de]} elige qué carta ${f.a === yo ? 'darte' : `darle a ${nombres[f.a]}`}…`
                : f.t === 'eligen' && f.faltan.length > 0 && f.faltan[0] !== yo
                  ? `${nombres[f.faltan[0]]} elige qué carta ${f.que === 'vater' ? 'tirar al váter' : 'poner en la cena'}…`
                  : f.t === 'rebuscar' && f.j !== yo
                    ? `${nombres[f.j]} rebusca en el montón…`
                    : ''

  const ultimaElegida = elegidas[elegidas.length - 1]?.t ?? null
  const ayuda = ultimaElegida
    ? ''
    : !elegidas.length && p.puedoJugar && !fueraDeTurno && !p.aCiegas
      ? 'Toca cartas para echarlas o roba para acabar. Mantén pulsada una para ver qué hace'
      : fueraDeTurno && p.puedoJugar
        ? 'Tienes la Cola ¡ya!: la puedes echar cuando quieras'
        : !acabada && !p.aCiegas && p.miMano.length > 0
          ? 'Toca una carta para ver qué hace'
          : ''

  // ── Las piezas: en el ordenador van de arriba abajo; en el móvil tumbado, el juego a la izquierda y una columna a la derecha ──
  const alinear = ap.si ? 'justify-end' : 'justify-center'
  const etiquetaSuya = varios ? null : (
    <div className={`flex flex-wrap items-center gap-2 ${alinear}`}>
      <EtiquetaJugador nombre={nombres[el]} extra={`${p.suMano.length} ${p.suMano.length === 1 ? 'carta' : 'cartas'}`} leToca={p.leToca === el} />
      {p.diarreaGuardada[el] && <Peste texto="Lleva una Diarrea en el pañal" />}
    </div>
  )
  const etiquetaMia = (
    <div className={`flex flex-wrap items-center gap-2 ${alinear}`}>
      <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'carta' : 'cartas'}`} leToca={p.leToca === yo} soyYo />
      {p.diarreaGuardada[yo] && <Peste texto="Llevas una Diarrea en el pañal" />}
    </div>
  )

  // A más de dos: cada rival en su caja, con sus cartas en pequeño (las manchadas, a la vista)
  const wMini = ap.si ? q(18) : entre(20, Math.floor(ancho * 0.032), 28)
  const maxMini = ap.si ? 6 : 9
  const rivales = (
    <div className={`flex w-full gap-1.5 sm:gap-2 ${ap.si ? 'flex-nowrap justify-center' : 'flex-wrap items-start justify-center'}`}>
      {p.otros.map((o) => {
        const suTurno = p.leToca === o.a
        return (
          <div
            key={o.a}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-2 py-1.5 ${o.fuera ? 'bg-black/15 opacity-50' : 'bg-black/25'} ${suTurno ? 'ring-2 ring-amber-300/80' : ''}`}
          >
            <EtiquetaJugador nombre={nombres[o.a]} extra={o.fuera ? 'Fuera' : `${o.mano.length} ${o.mano.length === 1 ? 'carta' : 'cartas'}`} leToca={suTurno} sitio={o.a} compacta />
            {!o.fuera && o.mano.length > 0 && (
              <div className="flex items-center" style={{ height: Math.round(wMini * 1.4) }}>
                {o.mano.slice(0, maxMini).map((c, i) => (
                  <div key={c.id} className={c.t ? 'cursor-help' : ''} style={{ marginLeft: i ? -Math.round(wMini * 0.55) : 0, zIndex: i }} onClick={c.t ? () => ver(c.t as Tipo) : undefined}>
                    <CartaPoo t={c.t} bocaAbajo={!c.t} marcada={c.marcada} ancho={wMini} de="suyo" />
                  </div>
                ))}
                {o.mano.length > maxMini && <span className="ml-1 text-[10px] font-semibold text-white/70">+{o.mano.length - maxMini}</span>}
              </div>
            )}
            {o.guardada && !o.fuera && <Peste texto="Lleva una Diarrea en el pañal" />}
          </div>
        )
      })}
    </div>
  )

  // Su mano boca abajo (las manchadas, a la vista)
  const susCartas = (
    <div className="relative flex shrink-0 justify-center" style={{ height: Math.round(wSuyo * 1.4) + 10, width: Math.max(wSuyo, wSuyo + pasoSuyo * (p.suMano.length - 1)) }}>
      <AnimatePresence initial={false}>
        {p.suMano.map((c, i) => {
          const giro = (i - (p.suMano.length - 1) / 2) * 3
          return (
            <motion.div
              key={c.id}
              className={`absolute left-0 top-0 ${c.t ? 'cursor-help' : ''}`}
              initial={{ x: i * pasoSuyo, y: 90, opacity: 0, scale: 0.7 }}
              animate={{ x: i * pasoSuyo, y: Math.abs(giro) * 0.6 + (c.marcada ? 6 : 0), rotate: -giro, opacity: 1, scale: 1 }}
              exit={{ y: 150, opacity: 0, scale: 0.8, transition: { duration: 0.3 } }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              style={{ zIndex: i }}
              onClick={c.t ? () => ver(c.t) : undefined}
            >
              <CartaPoo t={c.t} bocaAbajo={!c.t} marcada={c.marcada} ancho={wSuyo} de="suyo" />
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )

  const chips = (
    <div className={`flex flex-wrap items-center gap-1.5 ${ap.si ? 'justify-end text-[10px]' : 'justify-center text-[11px]'}`}>
      <Chip>{nombresDePaquetes(p.paquetes)}</Chip>
      {p.turnos > 1 && !acabada && <Chip tono="naranja">{p.turno === yo ? `Te quedan ${p.turnos} turnos` : `A ${nombres[p.turno]} le quedan ${p.turnos} turnos`}</Chip>}
      {p.apagon !== null && (
        <Chip tono="oscuro">
          <Moon className="h-3 w-3" /> {p.apagon === yo ? 'Tu próximo turno, a oscuras' : `${nombres[p.apagon]} jugará a oscuras`}
        </Chip>
      )}
      {p.meLoPido !== null && (
        <Chip tono="amarillo">
          {p.meLoPido === yo
            ? `La próxima que robe ${varios && p.meLoPidoA !== null ? nombres[p.meLoPidoA] : nombres[el]} es tuya`
            : !varios || p.meLoPidoA === yo
              ? `Tu próxima carta es para ${nombres[p.meLoPido]}`
              : `${nombres[p.meLoPido]} se pide la próxima de ${p.meLoPidoA !== null ? nombres[p.meLoPidoA] : 'otro'}`}
        </Chip>
      )}
    </div>
  )

  // Lo que sabes del mazo
  const sabes = (
    <AnimatePresence>
      {conocidas.length > 0 && !acabada && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex shrink-0 items-center gap-2 rounded-xl bg-black/25 px-2.5 py-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-white/60">Sabes</span>
          <div className="flex gap-1.5">
            <AnimatePresence initial={false}>
              {conocidas.slice(0, 4).map((k) => (
                <motion.div
                  key={`${k.pos}-${k.t}`}
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0 }}
                  className="flex cursor-help flex-col items-center gap-0.5"
                  title={`${ordinal(k.pos)}: ${nombreDe(k.t)}`}
                  onClick={() => ver(k.t)}
                >
                  <CartaPoo t={k.t} ancho={ap.si ? q(28) : 30} luz={esBomba(k.t) ? 'rgba(239,68,68,.9)' : undefined} />
                  <span className={`text-[9px] font-bold tabular-nums ${k.pos === 0 ? 'text-amber-200' : 'text-white/70'}`}>{ordinal(k.pos)}</span>
                </motion.div>
              ))}
            </AnimatePresence>
            {conocidas.length > 4 && <span className="self-center text-[10px] text-white/60">+{conocidas.length - 4}</span>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  // El «olorómetro», el mazo y el montón (en el móvil tumbado, también lo que sabes)
  const mazoYMonton = (
    <div className="relative flex items-center justify-center gap-3 sm:gap-8">
      <Olorometro riesgo={riesgo} alto={Math.round(centro * 1.4)} sabeArriba={Boolean(arriba)} />
      <motion.button
        type="button"
        disabled={!p.puedoRobar || enviando}
        onClick={robar}
        whileTap={p.puedoRobar ? { scale: 0.93, rotate: -3 } : undefined}
        className="relative shrink-0 disabled:cursor-default"
        style={{ width: centro, height: Math.round(centro * 1.4) }}
        title={p.puedoRobar ? 'Robar y acabar' : 'El mazo'}
        aria-label={`Mazo: ${p.enMazo} cartas`}
      >
        {[3, 2, 1].map((k) =>
          p.enMazo > k ? (
            <div key={k} className="absolute" style={{ top: -k * 2, left: k * 1.5 }}>
              <CartaPoo t={null} ancho={centro} />
            </div>
          ) : null,
        )}
        {p.enMazo > 0 ? (
          <motion.div animate={p.puedoRobar ? { y: [0, -6, 0] } : { y: 0 }} transition={p.puedoRobar ? { repeat: Infinity, duration: 1.3 } : { duration: 0.2 }} className="relative">
            <CartaPoo t={null} ancho={centro} luz={p.puedoRobar ? 'rgba(252,211,77,.9)' : undefined} />
          </motion.div>
        ) : (
          <div className="grid h-full w-full place-items-center rounded-lg border-2 border-dashed border-white/20 text-[10px] text-white/40">Vacío</div>
        )}
        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">{p.enMazo}</span>
        <AnimatePresence>{destello?.t === 'cadena' && <Remolino key={destello.k} />}</AnimatePresence>
      </motion.button>

      <button
        type="button"
        disabled={!montonTipos.length}
        onClick={() => ver(montonTipos[montonTipos.length - 1] ?? null)}
        className="relative shrink-0 cursor-help disabled:cursor-default"
        style={{ width: centro, height: Math.round(centro * 1.4) }}
        title={montonTipos.length ? 'Toca para ver qué hace la de arriba' : undefined}
        aria-label={montonTipos.length ? `Montón: ${nombreDe(montonTipos[montonTipos.length - 1])}` : 'Montón vacío'}
      >
        {!montonTipos.length && <div className="absolute inset-0 grid place-items-center rounded-lg border-2 border-dashed border-white/15 text-[10px] text-white/35">Montón</div>}
        {montonIds.slice(-5).map((id, i, a) => {
          const t = montonTipos[montonTipos.length - a.length + i]
          const esUltima = i === a.length - 1
          return (
            <motion.div
              key={id}
              className="absolute inset-0"
              initial={esUltima ? { y: desdeArriba ? -150 : 150, rotate: desdeArriba ? -30 : 30, scale: 1.25, opacity: 0 } : false}
              animate={{ y: 0, rotate: ((id * 47) % 28) - 14, scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            >
              <CartaPoo t={t} ancho={centro} />
            </motion.div>
          )
        })}
        {montonTipos.length > 0 && <span className="absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] tabular-nums text-white/80">{montonTipos.length}</span>}
      </button>
      {ap.si && <div className="ml-1">{sabes}</div>}
    </div>
  )

  // Lo último que ha pasado y qué toca
  const registro = (
    <div className={`flex min-h-[54px] flex-col justify-end ${ap.si ? 'items-end text-right' : 'items-center text-center'}`}>
      <AnimatePresence initial={false} mode="popLayout">
        {feed.map((x, i) => (
          <motion.div
            key={x.n}
            layout
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: i === feed.length - 1 ? 0.95 : 0.4 + i * 0.15, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`${ap.si ? 'text-[11px] leading-snug' : 'text-xs'} ${i === feed.length - 1 ? 'font-medium text-white' : 'text-white/70'}`}
          >
            {x.texto}
          </motion.div>
        ))}
      </AnimatePresence>
      <div className={`mt-0.5 font-semibold ${ap.si ? 'text-xs leading-snug' : 'text-sm'} ${p.leToca === yo ? 'text-amber-200' : 'text-white/90'}`}>{queHacer}</div>
    </div>
  )

  // Tu mano en abanico, viva: se levanta al pasar el ratón o el dedo (solo transform, sin muelles por carta) y, mantenida, enseña qué hace
  const altoCarta = Math.round(w * 1.4)
  const abanico = (
    <div {...mano.contenedor} className="relative isolate mx-auto shrink-0" style={{ ...mano.contenedor.style, height: altoCarta + 28, width: Math.max(w, w + pasoMio * (p.miMano.length - 1)) }}>
      <AnimatePresence>
        {p.miMano.map((c, i) => {
          const elegida = sel.includes(c.id)
          const vale = puedeElegir(c)
          const giro = (i - (p.miMano.length - 1) / 2) * (p.miMano.length > 9 ? 1.6 : 3.2)
          const brilla = fueraDeTurno && c.t === 'colaya' && vale
          return (
            <motion.button
              key={c.id}
              type="button"
              data-mano={i}
              onClick={() => {
                if (enviando) return
                if (vale) pulsar(c)
                else ver(c.t)
              }}
              aria-disabled={!vale}
              className={`absolute left-0 top-[20px] ${vale ? '' : 'cursor-help'}`}
              initial={{ x: i * pasoMio, y: -150, opacity: 0, scale: 0.6, rotate: 20 }}
              animate={{ x: i * pasoMio, y: (elegida ? -22 : 0) + Math.abs(giro) * 0.9, rotate: elegida ? 0 : giro, opacity: 1, scale: elegida ? 1.04 : 1 }}
              exit={{ y: -200, opacity: 0, scale: 0.7, transition: { duration: 0.25 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              style={{ zIndex: mano.sobre === i ? 100 : elegida ? 50 + i : i }}
              aria-pressed={elegida}
              aria-label={c.t ? nombreDe(c.t) : 'Carta a oscuras'}
            >
              <div style={mano.levantar(i, altoCarta, vale)}>
                <CartaPoo t={c.t} bocaAbajo={!c.t} marcada={c.marcada} ancho={w} luz={elegida ? '#FCD34D' : brilla ? 'rgba(190,242,100,.9)' : undefined} />
              </div>
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )

  // Echar lo elegido y robar
  const botones = (
    <div className={`flex gap-2 ${ap.si ? 'flex-col items-end' : 'min-h-[44px] flex-wrap items-center justify-center'}`}>
      <AnimatePresence mode="popLayout">
        {accion && (
          <motion.button
            key="jugar"
            layout
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            whileTap={accion.ok ? { scale: 0.94 } : undefined}
            type="button"
            disabled={!accion.ok || enviando}
            onClick={() => jugar()}
            className={`rounded-xl px-4 py-2 text-sm font-bold shadow ${accion.ok ? 'bg-amber-300 text-black shadow-[0_0_20px_rgba(252,211,77,.45)] hover:bg-amber-200' : 'cursor-not-allowed bg-black/30 text-white/60'}`}
          >
            {accion.texto}
          </motion.button>
        )}
        {sel.length > 0 && (
          <motion.button key="quitar" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} type="button" onClick={() => setSel([])} className="px-1 text-xs text-white/60 hover:text-white">
            Quitar
          </motion.button>
        )}
        {p.puedoRobar && (
          <motion.button
            key="robar"
            layout
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            disabled={enviando}
            onClick={robar}
            className="rounded-xl bg-white/90 px-5 py-2 text-sm font-bold text-black shadow hover:bg-white disabled:opacity-50"
          >
            Robar{p.turnos > 1 ? ` (${p.turnos})` : ''}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
  // La elegida, con lo que hace (y tocándola, en grande)
  const ayudaJSX = ultimaElegida ? (
    <button
      type="button"
      onClick={() => ver(ultimaElegida)}
      className={`flex items-center gap-2 rounded-xl bg-black/30 px-2 py-1.5 text-left ring-1 ring-white/10 transition hover:bg-black/45 ${ap.si ? 'w-full' : 'max-w-md'}`}
    >
      <CartaPoo t={ultimaElegida} ancho={ap.si ? q(24) : 28} />
      <span className="min-w-0">
        <span className="block text-[11px] font-bold leading-tight text-white">
          {nombreDe(ultimaElegida)} <span className="font-medium text-amber-200/80">· ¿qué hace?</span>
        </span>
        <span className={`block text-[11px] leading-snug text-white/75 ${ap.si ? 'line-clamp-2' : ''}`}>{CARTAS[ultimaElegida].texto}</span>
      </span>
    </button>
  ) : (
    <div className={`text-[11px] leading-snug text-white/60 ${ap.si ? 'line-clamp-3 text-right' : 'min-h-[16px] max-w-xl px-2 text-center'}`}>{ayuda}</div>
  )

  // Los efectos, por encima de todo
  const capas = (
    <>
      <Linterna activa={p.aCiegas && !acabada} sigueAlRaton={!ap.si} />
      <Salpicones lista={salpicones} />
      <Destellos d={destello} />
      <Gritos g={gritos[0] ?? null} />
      <Ensenada r={revelada} ancho={ancho} altoMax={ap.si ? ap.alto : undefined} onCerrar={() => setRevelada(null)} />
    </>
  )

  // Lo que está en el aire (y el ¡Ocupado!) y lo que te toca decidir
  const wElegir = ap.si ? q(52) : entre(50, Math.floor(ancho * 0.12), 76)
  const encima = (
    <>
      <AnimatePresence>
        {f.t === 'aire' && !acabada && (
          <EnElAire
            key={`aire-${p.descarteIds[p.descarteIds.length - f.tipos.length - f.ocupados.length] ?? 0}`}
            f={f}
            p={p}
            nombres={nombres}
            wAire={ap.si ? q(68) * (f.tipos.length > 3 ? 0.75 : 1) : entre(62, Math.floor(ancho * 0.14), 112) * (f.tipos.length > 3 ? 0.75 : 1)}
            derecha={ap.si ? columna + 12 : 0}
            apaisado={ap.si}
            enviando={enviando}
            hacer={hacer}
            ver={ver}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {eligiendo && necesita && accion?.ok && (
          <Dialogo key="contra" titulo="¿A quién se la echas?" sub={accion.texto} onCerrar={cancelarJugada}>
            <div className="flex flex-wrap justify-center gap-2">
              {p.objetivos.map((a) => {
                const o = p.otros.find((x) => x.a === a)
                return (
                  <motion.button
                    key={a}
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.95 }}
                    disabled={enviando}
                    onClick={() => jugar(undefined, a)}
                    className="flex min-w-[96px] flex-col items-center gap-0.5 rounded-xl bg-white/10 px-3 py-2 text-white ring-1 ring-white/15 hover:bg-white/20 disabled:opacity-50"
                  >
                    <span className="text-sm font-bold">{nombres[a]}</span>
                    <span className="text-[11px] text-white/65">
                      {o ? `${o.mano.length} ${o.mano.length === 1 ? 'carta' : 'cartas'}` : ''}
                      {o?.guardada ? ' · pañal' : ''}
                    </span>
                  </motion.button>
                )
              })}
            </div>
          </Dialogo>
        )}
        {pidiendo && accion?.trio && (
          <Dialogo key="trio" titulo="Trío: ¿qué carta le pides?" sub={`Si ${nombres[contra ?? el]} la tiene, te la tiene que dar`} onCerrar={cancelarJugada}>
            <div className="flex flex-wrap justify-center gap-2">
              {TIPOS.filter((t) => !esBomba(t) && (!CARTAS[t].paquete || p.paquetes.includes(CARTAS[t].paquete as Paquete))).map((t) => (
                <motion.button key={t} type="button" whileHover={{ y: -4, scale: 1.05 }} whileTap={{ scale: 0.95 }} disabled={enviando} onClick={() => jugar(t)} className="flex flex-col items-center">
                  <CartaPoo t={t} ancho={ap.si ? q(48) : 60} />
                </motion.button>
              ))}
            </div>
          </Dialogo>
        )}
        {f.t === 'explota' && f.j === yo && (
          <Dialogo key="explota" retraso={1.1} titulo="¡Te ha salido una Diarrea!" sub="Tienes pañal y papel: ¿qué haces?">
            <div className="grid w-full grid-cols-2 gap-3">
              <Opcion disabled={enviando} onClick={() => void hacer({ accion: 'guardar' })} carta="panal" titulo="Guardármela en el pañal" texto="Te quedas el papel. Si pierdes el pañal, se escapa" />
              <Opcion disabled={enviando} onClick={() => void hacer({ accion: 'papel' })} carta="papel" titulo="Gastar el papel" texto="Y la escondes en el mazo donde quieras" />
            </div>
          </Dialogo>
        )}
        {f.t === 'colocar' && f.j === yo && (
          <Dialogo
            key="colocar"
            titulo={f.que === 'diarrea' ? '¿Dónde escondes la Diarrea?' : f.que === 'retortijon' ? 'El Retortijón vuelve al mazo' : '¿Dónde entierras la de arriba?'}
            sub={
              f.que === 'diarrea'
                ? 'Solo tú sabrás dónde está (salvo que la pongas al azar)'
                : f.que === 'retortijon'
                  ? 'Boca arriba: los dos veréis dónde está. Si le vuelve a salir a alguien, pierde'
                  : 'No sabes qué carta es: tú decides dónde va'
            }
          >
            <ElegirSitio
              carta={f.que === 'tierra' ? null : f.que}
              enMazo={p.enMazo}
              siguiente={p.turnos > 1 ? 'ti (te queda otro turno)' : nombres[p.siguiente]}
              apaisado={ap.si}
              enviando={enviando}
              onElegir={(pos) => void hacer({ accion: 'colocar', pos })}
            />
          </Dialogo>
        )}
        {f.t === 'ordenar' && f.j === yo && f.cartas && (
          <Dialogo key="ordenar" titulo="Ordena las de arriba" sub={
              f.comparte
                ? `Arrastra para cambiar el orden. ${varios ? 'Los demás también las verán' : `${nombres[el]} también las verá`}`
                : 'Arrastra para cambiar el orden: la 1.ª es la siguiente que se roba'
            }>
            <Ordenar cartas={f.cartas} ancho={ap.si ? q(80) : entre(64, Math.floor(ancho * 0.22), 118)} enviando={enviando} onListo={(ids) => void hacer({ accion: 'ordenar', ids })} />
          </Dialogo>
        )}
        {f.t === 'dar' && f.de === yo && (
          <Dialogo key="dar" titulo={`${nombres[f.a]} te pide papel`} sub="Elige qué carta le das">
            <ElegirCarta cartas={p.miMano} ancho={wElegir} boton="Dársela" enviando={enviando} onElegir={(id) => void hacer({ accion: 'dar', id })} />
          </Dialogo>
        )}
        {f.t === 'eligen' && f.faltan[0] === yo && (
          <Dialogo
            key="eligen"
            titulo={f.que === 'vater' ? 'Todo al váter' : 'Cena de Navidad'}
            sub={f.que === 'vater' ? 'Elige qué carta tuya tiras al mazo (luego se baraja)' : 'Elige qué carta tuya pones encima del mazo, boca abajo (solo tú sabrás cuál es)'}
          >
            <ElegirCarta cartas={p.miMano} ancho={wElegir} boton={f.que === 'vater' ? 'Tirarla' : 'Ponerla'} enviando={enviando} onElegir={(id) => void hacer({ accion: 'elegir', id })} />
          </Dialogo>
        )}
        {f.t === 'rebuscar' && f.j === yo && (
          <Dialogo key="rebuscar" titulo="Cinco distintas" sub="Coge la que quieras del montón">
            <ElegirCarta
              cartas={p.descarteIds.map((id, i) => ({ id, t: p.descarte[i] })).filter((c) => !f.sin.includes(c.id)).reverse()}
              ancho={ap.si ? q(46) : entre(50, Math.floor(ancho * 0.11), 72)}
              boton="Cogerla"
              enviando={enviando}
              onElegir={(id) => void hacer({ accion: 'rebuscar', id })}
            />
          </Dialogo>
        )}
      </AnimatePresence>

      {/* «¿Qué hace esta carta?», por encima de todo; se cierra tocando donde sea */}
      <AnimatePresence>
        {detalle && (
          <motion.div
            key="detalle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 z-40 grid place-items-center bg-black/60 p-2 sm:p-4"
            onClick={cerrarDetalle}
          >
            <motion.div
              initial={{ scale: 0.9, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              data-desliza
              className="relative max-h-full overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0D262D] p-4 pr-8 shadow-2xl"
            >
              <button type="button" aria-label="Cerrar" onClick={() => setDetalle(null)} className="absolute right-2 top-2 rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
              <DetalleDeCartaPoo t={detalle} ancho={ap.si ? Math.min(q(132), Math.floor((ap.alto - 48) / 1.4)) : entre(140, Math.floor(ancho * 0.2), 184)} apaisado={ap.si} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )

  // EN EL MÓVIL TUMBADO: el juego a la izquierda (su mano, el mazo y la tuya) y una columna a la derecha con quién es quién, lo que pasa y los botones
  if (ap.si)
    return (
      <div ref={caja} className="relative flex h-full w-full gap-3">
        {capas}
        <motion.div animate={sacudida} className="flex min-w-0 flex-1 flex-col items-center justify-between">
          {varios ? rivales : susCartas}
          {mazoYMonton}
          {abanico}
        </motion.div>
        <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-1" style={{ width: columna }}>
          <div className="flex flex-col items-end gap-1.5">
            {etiquetaSuya}
            {chips}
          </div>
          {registro}
          <div className="flex flex-col items-end gap-1.5">
            {botones}
            {ayudaJSX}
            {etiquetaMia}
          </div>
        </div>
        {encima}
      </div>
    )

  return (
    <div ref={caja} className="relative flex min-h-[560px] flex-col sm:min-h-[600px]">
      {capas}
      <motion.div animate={sacudida} className="flex flex-1 flex-col justify-between gap-2">
        <div className="flex flex-col items-center gap-1.5">
          {varios ? rivales : etiquetaSuya}
          {!varios && susCartas}
        </div>
        <div className="flex flex-col items-center gap-2">
          {chips}
          {mazoYMonton}
          {sabes}
          {registro}
        </div>
        <div className="flex flex-col items-center gap-1.5">
          {abanico}
          {etiquetaMia}
          {botones}
          {ayudaJSX}
        </div>
      </motion.div>
      {encima}
    </div>
  )
}

/** Qué se echaría con las cartas elegidas (y si vale) */
function accionDe(elegidas: CartaVista[], aCiegas: boolean): { ok: boolean; texto: string; trio?: boolean; jugada?: Jugada } | null {
  if (!elegidas.length) return null
  if (aCiegas) return elegidas.length === 1 ? { ok: true, texto: 'Echarla a ciegas' } : { ok: false, texto: 'A oscuras, solo una' }
  const tipos = elegidas.map((c) => c.t).filter((t): t is Tipo => Boolean(t))
  if (tipos.length === 1) {
    const t = tipos[0]
    if (seJuegaSola(t)) return { ok: true, texto: t === 'colaya' ? '¡Cola ya!' : `Echar ${nombreDe(t)}`, jugada: { t: 'carta', tipo: t } }
    const porque: Partial<Record<string, string>> = {
      papel: 'El papel se gasta solo',
      ocupado: 'El ¡Ocupado! es para cortar',
      diarrea: 'La Diarrea no se echa',
      panal: 'El pañal se queda en la mano',
      caca: 'Las cacas, en pareja o trío',
    }
    return { ok: false, texto: porque[t] ?? porque[CARTAS[t].clase] ?? 'Esa no se echa' }
  }
  const comb = combinacion(tipos)
  if (comb === 'pareja') return { ok: true, texto: 'Pareja: le robas una', jugada: { t: 'pareja' } }
  if (comb === 'trio') return { ok: true, texto: 'Trío: le pides una', trio: true, jugada: { t: 'trio', pide: 'papel' } }
  if (comb === 'cinco') return { ok: true, texto: 'Cinco distintas: al montón', jugada: { t: 'cinco' } }
  return { ok: false, texto: 'Eso no va junto' }
}

// ─── Piezas de la mesa ──────────────────────────────────────────────────────────────────────────────────────────────

function Chip({ children, tono }: { children: ReactNode; tono?: 'naranja' | 'oscuro' | 'amarillo' }) {
  const color = tono === 'naranja' ? 'bg-orange-400/90 text-black' : tono === 'oscuro' ? 'bg-slate-950/80 text-slate-200' : tono === 'amarillo' ? 'bg-amber-300/90 text-black' : 'bg-black/30 text-white/75'
  return (
    <motion.span layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${color}`}>
      {children}
    </motion.span>
  )
}

/** Lo probable que es que la siguiente sea una bomba (con lo que sabes) */
function Olorometro({ riesgo, alto, sabeArriba }: { riesgo: number; alto: number; sabeArriba: boolean }) {
  const pct = Math.round(riesgo * 100)
  const color = riesgo >= 0.99 ? '#DC2626' : riesgo > 0.3 ? '#8B5A2B' : riesgo > 0.12 ? '#F59E0B' : '#84CC16'
  return (
    <div className="flex flex-col items-center gap-1" title={sabeArriba ? (riesgo ? '¡La de arriba es una bomba!' : 'La de arriba es segura') : 'Lo probable que es que la siguiente sea una bomba'}>
      <Wind className="h-3.5 w-3.5 text-white/60" />
      <div className="relative w-3 overflow-hidden rounded-full bg-black/40 ring-1 ring-white/10" style={{ height: alto - 34 }}>
        <motion.div className="absolute inset-x-0 bottom-0 rounded-full" animate={{ height: `${Math.max(4, pct)}%`, backgroundColor: color }} transition={{ type: 'spring', stiffness: 120, damping: 18 }} />
        {riesgo >= 0.99 && <motion.div className="absolute inset-0 bg-red-500" animate={{ opacity: [0, 0.6, 0] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
      </div>
      <span className="text-[10px] font-bold tabular-nums" style={{ color }}>
        {pct}%
      </span>
    </div>
  )
}

/** Las nubecitas de peste: lleva una Diarrea guardada */
function Peste({ texto }: { texto: string }) {
  return (
    <span className="relative inline-flex items-center gap-1 rounded-full bg-lime-400/20 px-2 py-0.5 text-[10px] font-semibold text-lime-200" title={texto}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute h-3 w-3 rounded-full"
          style={{ left: 4 + i * 10, top: -4, background: 'radial-gradient(closest-side, rgba(190,242,100,.7), rgba(190,242,100,0))' }}
          animate={{ y: [0, -9, -16], opacity: [0, 0.9, 0], scale: [0.6, 1.1, 1.5] }}
          transition={{ repeat: Infinity, duration: 1.8, delay: i * 0.55 }}
        />
      ))}
      <Lock className="h-3 w-3" /> Pañal con sorpresa
    </span>
  )
}

/** La jugada en el aire: las cartas, los ¡Ocupado! que le caen encima y quién tiene que contestar */
function EnElAire({
  f,
  p,
  nombres,
  wAire,
  derecha,
  apaisado,
  enviando,
  hacer,
  ver,
}: {
  f: Extract<VistaPoo['fase'], { t: 'aire' }>
  p: VistaPoo
  nombres: readonly string[]
  wAire: number
  /** Lo que ocupa la columna de la derecha en el móvil tumbado: se centra en lo que queda */
  derecha: number
  apaisado: boolean
  enviando: boolean
  hacer: Hacer
  /** Tocar una carta: ver qué hace */
  ver: (t: Tipo) => void
}) {
  const yo = p.yo
  const varios = p.otros.length > 1
  const el = p.otros[0]?.a ?? p.siguiente
  const meToca = f.espera === yo
  const ventana = f.espera === null
  const puedoCortar = p.puedoOcupado
  const impar = f.ocupados.length % 2 === 1
  const ultimo = f.ocupados[f.ocupados.length - 1]
  const titulo =
    f.ocupados.length === 0
      ? f.j === yo
        ? `Echas ${jugadaTexto(f.jugada)}${varios && f.a !== null ? ` a ${nombres[f.a]}` : ''}`
        : CARTAS_CONTRA(f.jugada) && f.a === yo
          ? `${nombres[f.j]} te echa ${jugadaTexto(f.jugada)}`
          : CARTAS_CONTRA(f.jugada) && f.a !== null
            ? `${nombres[f.j]} le echa ${jugadaTexto(f.jugada)} a ${nombres[f.a]}`
            : `${nombres[f.j]} echa ${jugadaTexto(f.jugada)}`
      : `¡Ocupado! de ${ultimo === yo ? 'ti' : nombres[ultimo]}${f.ocupados.length > 1 ? ` (van ${f.ocupados.length})` : ''}`
  const estado = f.ocupados.length === 0 ? null : impar ? 'Ahora mismo se anula…' : 'Vuelve a estar en pie…'

  // Sin ¡Ocupado! que echar: se contesta «vale» solo, al rato
  useEffect(() => {
    if (!meToca || p.tengoOcupado) return
    const t = setTimeout(() => void hacer({ accion: 'vale' }), 1200 + Math.random() * 1200)
    return () => clearTimeout(t)
  }, [meToca, p.tengoOcupado]) // eslint-disable-line react-hooks/exhaustive-deps

  const interactivo = meToca || (ventana && puedoCortar)
  return (
    <motion.div
      className={`absolute inset-y-0 left-0 z-[25] flex items-center justify-center ${apaisado ? 'pb-8' : 'pb-24 sm:pb-28'} ${interactivo ? '' : 'pointer-events-none'}`}
      style={{ right: derecha }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
    >
      {meToca && <div className="absolute inset-0 bg-black/50" />}
      <motion.div
        initial={{ scale: 0.85, y: 10 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 30 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        className="relative flex max-w-[92%] flex-col items-center gap-2.5 rounded-2xl bg-[#0B2229]/92 px-4 py-3 shadow-2xl ring-1 ring-white/10"
      >
        <div className="text-sm font-bold text-white">{titulo}</div>
        {estado && <div className="-mt-2 text-[11px] text-white/60">{estado}</div>}
        <div className="relative flex justify-center -space-x-5 py-1">
          {f.tipos.map((t, i) => (
            <motion.div
              key={i}
              initial={{ y: f.j === yo ? 170 : -170, rotate: (i - 1) * 25, opacity: 0, scale: 0.7 }}
              animate={{ y: 0, rotate: (i - (f.tipos.length - 1) / 2) * 7, opacity: impar ? 0.45 : 1, scale: impar ? 0.94 : 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 22, delay: i * 0.05 }}
              className="pointer-events-auto cursor-help"
              onClick={() => ver(t)}
            >
              <CartaPoo t={t} ancho={wAire} />
            </motion.div>
          ))}
          {f.ocupados.map((q, i) => (
            <div key={`o${i}`} className="pointer-events-none absolute inset-0 grid place-items-center">
              <motion.div
                initial={{ scale: 2.6, opacity: 0, rotate: q === yo ? 30 : -30 }}
                animate={{ scale: 0.92, opacity: 1, rotate: -14 + i * 18 }}
                transition={{ type: 'spring', stiffness: 420, damping: 14 }}
              >
                <CartaPoo t="ocupado" ancho={wAire * 0.9} />
              </motion.div>
            </div>
          ))}
        </div>
        {ventana && (
          <div className="flex w-full flex-col items-center gap-2">
            <div className="h-1.5 w-full min-w-[160px] overflow-hidden rounded-full bg-white/15">
              <motion.div className="h-full origin-left rounded-full bg-amber-300" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: VENTANA_MS / 1000, ease: 'linear' }} />
            </div>
            {f.j === yo ? (
              <div className="text-[11px] text-white/65">{varios ? 'Los demás pueden' : `${nombres[el]} puede`} decir ¡Ocupado!…</div>
            ) : puedoCortar ? (
              <BotonOcupado disabled={enviando} onClick={() => void hacer({ accion: 'ocupado' })} />
            ) : (
              <div className="text-[11px] text-white/65">No tienes ¡Ocupado!: va a salir</div>
            )}
          </div>
        )}
        {f.espera !== null && f.espera !== yo && (
          <div className="flex items-center gap-1 text-[11px] text-white/65">
            {nombres[f.espera]} decide si dice ¡Ocupado!
            <Puntos />
          </div>
        )}
        {meToca && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {p.tengoOcupado ? (
              <BotonOcupado disabled={enviando} onClick={() => void hacer({ accion: 'ocupado' })} />
            ) : (
              <span className="text-[11px] text-white/60">No tienes ¡Ocupado!</span>
            )}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={enviando}
              onClick={() => void hacer({ accion: 'vale' })}
              className="rounded-xl bg-white/90 px-4 py-2 text-sm font-bold text-black shadow hover:bg-white disabled:opacity-50"
            >
              {impar ? 'Vale, se anula' : 'Vale'}
            </motion.button>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}

const CARTAS_CONTRA = (j: Jugada) => j.t !== 'carta' || Boolean(CARTAS[j.tipo].contra)

function BotonOcupado({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      initial={{ scale: 0.4, rotate: -12 }}
      animate={{ scale: [1, 1.1, 1], rotate: 0 }}
      transition={{ scale: { repeat: Infinity, duration: 0.7 }, rotate: { type: 'spring' } }}
      whileTap={{ scale: 0.9 }}
      disabled={disabled}
      onClick={onClick}
      className="rounded-xl bg-red-500 px-5 py-2 text-sm font-black uppercase tracking-wide text-white shadow-[0_0_26px_rgba(239,68,68,.7)] ring-2 ring-white/70 disabled:opacity-60"
    >
      ¡Ocupado!
    </motion.button>
  )
}

function Puntos() {
  return (
    <span className="inline-flex gap-0.5">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="h-1 w-1 rounded-full bg-white/70" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.2 }} />
      ))}
    </span>
  )
}

function Dialogo({ titulo, sub, children, onCerrar, retraso = 0 }: { titulo: string; sub?: string; children: ReactNode; onCerrar?: () => void; retraso?: number }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: retraso } }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 grid place-items-center bg-black/60 p-2 sm:p-4" onClick={onCerrar}>
      <motion.div
        initial={{ scale: 0.85, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 10 }}
        transition={{ type: 'spring', stiffness: 280, damping: 22, delay: retraso }}
        onClick={(ev) => ev.stopPropagation()}
        data-desliza
        className="flex max-h-full w-full max-w-xl flex-col items-center gap-3 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#0D262D]/95 p-4 text-center shadow-2xl sm:p-5"
      >
        <div className="text-base font-bold text-white sm:text-lg">{titulo}</div>
        {sub && <div className="-mt-2 max-w-md text-xs text-white/65">{sub}</div>}
        {children}
        {onCerrar && (
          <button type="button" onClick={onCerrar} className="text-xs text-white/55 hover:text-white">
            Cancelar
          </button>
        )}
      </motion.div>
    </motion.div>
  )
}

function Opcion({ carta, titulo, texto, onClick, disabled }: { carta: Tipo; titulo: string; texto: string; onClick: () => void; disabled: boolean }) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.96 }}
      disabled={disabled}
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-white/5 p-3 hover:border-amber-300/70 hover:bg-amber-300/10 disabled:opacity-50"
    >
      <CartaPoo t={carta} ancho={70} />
      <span className="text-sm font-bold text-white">{titulo}</span>
      <span className="text-[11px] leading-snug text-white/60">{texto}</span>
    </motion.button>
  )
}

/** Dónde se mete la carta en el mazo */
function ElegirSitio({
  carta,
  enMazo,
  siguiente,
  apaisado,
  enviando,
  onElegir,
}: {
  carta: Tipo | null
  enMazo: number
  siguiente: string
  apaisado: boolean
  enviando: boolean
  onElegir: (pos: number | 'azar') => void
}) {
  const [pos, setPos] = useState(0)
  const atajos: { etiqueta: string; pos: number }[] = [
    { etiqueta: 'Arriba', pos: 0 },
    { etiqueta: '2.ª', pos: 1 },
    { etiqueta: '3.ª', pos: 2 },
    { etiqueta: 'En medio', pos: Math.floor(enMazo / 2) },
    { etiqueta: 'Abajo', pos: enMazo },
  ].filter((a, i, l) => a.pos <= enMazo && l.findIndex((b) => b.pos === a.pos) === i)
  // El mazo dibujado de lado: la carta escondida asoma en su sitio
  const rayas = Math.min(enMazo, 28)
  const marca = enMazo ? (pos / enMazo) * rayas : 0
  const deslizador = (
    <>
      <input type="range" min={0} max={enMazo} value={pos} onChange={(ev) => setPos(Number(ev.target.value))} className="w-full max-w-sm accent-amber-400" aria-label="Posición en el mazo" />
      <div className="text-sm font-semibold text-amber-200">{pos === 0 ? 'Arriba del todo' : pos === enMazo ? 'Abajo del todo' : `La ${ordinal(pos)} desde arriba`}</div>
      {pos === 0 && <div className="-mt-2 text-[11px] text-white/55">La siguiente que se robe: le toca a {siguiente}</div>}
    </>
  )
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex w-full items-center justify-center gap-3">
        <CartaPoo t={carta} ancho={apaisado ? 52 : 64} bocaAbajo={!carta} />
        <div className="relative h-[92px] w-12">
          {Array.from({ length: rayas }, (_, i) => (
            <div key={i} className="absolute left-0 h-[2px] w-full rounded bg-white/35" style={{ top: 4 + (i / Math.max(1, rayas)) * 82 }} />
          ))}
          <motion.div className="absolute -left-1.5 h-[6px] w-[60px] rounded bg-amber-700 ring-1 ring-amber-200" animate={{ top: 2 + (marca / Math.max(1, rayas)) * 82 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} />
          <span className="absolute -right-12 top-0 text-[10px] text-white/50">arriba</span>
          <span className="absolute -right-11 bottom-0 text-[10px] text-white/50">abajo</span>
        </div>
        {apaisado && <div className="ml-12 flex min-w-[220px] flex-col items-center gap-3">{deslizador}</div>}
      </div>
      {!apaisado && deslizador}
      <div className="flex flex-wrap justify-center gap-1.5">
        {atajos.map((a) => (
          <button key={a.etiqueta} type="button" onClick={() => setPos(a.pos)} className={`rounded-full px-2.5 py-1 text-xs ${pos === a.pos ? 'bg-amber-300 text-black' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}>
            {a.etiqueta}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <motion.button whileTap={{ scale: 0.95 }} type="button" disabled={enviando} onClick={() => onElegir(pos)} className="rounded-xl bg-amber-300 px-5 py-2 text-sm font-bold text-black shadow disabled:opacity-50">
          Esconderla aquí
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} type="button" disabled={enviando} onClick={() => onElegir('azar')} className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-50">
          Al azar
        </motion.button>
      </div>
    </div>
  )
}

/** Ordenar las de arriba arrastrando (o con las flechas) */
function Ordenar({ cartas, ancho, enviando, onListo }: { cartas: { id: number; t: Tipo }[]; ancho: number; enviando: boolean; onListo: (ids: number[]) => void }) {
  const [orden, setOrden] = useState(cartas.map((c) => c.id))
  const tipo = (id: number) => cartas.find((c) => c.id === id)?.t ?? 'ocupado'
  const mover = (i: number, d: -1 | 1) =>
    setOrden((o) => {
      const j = i + d
      if (j < 0 || j >= o.length) return o
      const n = [...o]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  return (
    <div className="flex flex-col items-center gap-3">
      <Reorder.Group axis="x" values={orden} onReorder={setOrden} className="flex gap-3">
        {orden.map((id, i) => (
          <Reorder.Item key={id} value={id} className="flex cursor-grab touch-none flex-col items-center gap-1 active:cursor-grabbing" whileDrag={{ scale: 1.08, rotate: 3, zIndex: 10 }}>
            <span className={`text-[11px] font-bold ${i === 0 ? 'text-amber-200' : 'text-white/60'}`}>{i === 0 ? '1.ª (la siguiente)' : ordinal(i)}</span>
            <CartaPoo t={tipo(id)} ancho={ancho} luz={esBomba(tipo(id)) ? 'rgba(239,68,68,.85)' : undefined} />
            <div className="flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => mover(i, -1)} className="rounded-md bg-white/10 p-0.5 text-white hover:bg-white/20 disabled:opacity-25" aria-label="Más arriba">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" disabled={i === orden.length - 1} onClick={() => mover(i, 1)} className="rounded-md bg-white/10 p-0.5 text-white hover:bg-white/20 disabled:opacity-25" aria-label="Más abajo">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </Reorder.Item>
        ))}
      </Reorder.Group>
      <motion.button whileTap={{ scale: 0.95 }} type="button" disabled={enviando} onClick={() => onListo(orden)} className="rounded-xl bg-amber-300 px-6 py-2 text-sm font-bold text-black shadow disabled:opacity-50">
        Listo
      </motion.button>
    </div>
  )
}

/** Elegir una carta (de tu mano o del montón) */
function ElegirCarta({ cartas, ancho, boton, enviando, onElegir }: { cartas: CartaVista[]; ancho: number; boton: string; enviando: boolean; onElegir: (id: number) => void }) {
  const [elegida, setElegida] = useState<number | null>(null)
  const c = cartas.find((x) => x.id === elegida)
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div data-desliza className="flex max-h-[46vh] flex-wrap justify-center gap-2 overflow-y-auto overscroll-contain p-2">
        {cartas.map((x) => (
          <motion.button key={x.id} type="button" whileHover={{ y: -5 }} whileTap={{ scale: 0.95 }} animate={{ y: elegida === x.id ? -8 : 0 }} onClick={() => setElegida(x.id)} aria-pressed={elegida === x.id}>
            <CartaPoo t={x.t} bocaAbajo={!x.t} marcada={x.marcada} ancho={ancho} luz={elegida === x.id ? '#FCD34D' : undefined} />
          </motion.button>
        ))}
      </div>
      <div className="min-h-[16px] text-[11px] text-white/60">{c?.t ? `${nombreDe(c.t)}: ${CARTAS[c.t].texto}` : ''}</div>
      <motion.button
        whileTap={{ scale: 0.95 }}
        type="button"
        disabled={elegida === null || enviando}
        onClick={() => elegida !== null && onElegir(elegida)}
        className="rounded-xl bg-amber-300 px-6 py-2 text-sm font-bold text-black shadow disabled:opacity-40"
      >
        {boton}
      </motion.button>
    </div>
  )
}

// ─── Los efectos ────────────────────────────────────────────────────────────────────────────────────────────────────

function Gritos({ g }: { g: Grito | null }) {
  return (
    <AnimatePresence>
      {g && (
        <motion.div key={g.k} className="pointer-events-none absolute inset-0 z-[40] grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
          <motion.div initial={{ scale: 0.2, rotate: -14 }} animate={{ scale: [0.2, 1.22, 1], rotate: [-14, 6, -3] }} transition={{ duration: 0.5, ease: 'easeOut' }} className="flex flex-col items-center px-2 text-center">
            <span className="text-5xl font-black tracking-tight sm:text-7xl" style={{ color: g.color, WebkitTextStroke: `2px ${g.borde}`, textShadow: '0 6px 0 rgba(0,0,0,.45)' }}>
              {g.texto}
            </span>
            <span className="mt-1 rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white">{g.sub}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** La carta que te llega (robada, dada, olida…): se enseña grande un momento y se va a tu mano */
function Ensenada({ r, ancho, altoMax, onCerrar }: { r: Revelada | null; ancho: number; altoMax?: number; onCerrar: () => void }) {
  const tope = altoMax ? Math.floor((altoMax - 90) / 1.4) : Infinity
  const w = Math.min(tope, r && r.cartas.length > 1 ? entre(76, Math.floor(ancho * 0.24), 124) : entre(120, Math.floor(ancho * 0.36), 170))
  return (
    <AnimatePresence>
      {r && (
        <motion.div
          key={r.k}
          className="absolute inset-0 z-[35] grid place-items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          onClick={onCerrar}
        >
          <div className="absolute inset-0 bg-black/35" />
          <div className="relative flex flex-col items-center gap-2" style={{ perspective: 900 }}>
            <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-full bg-black/60 px-3 py-1 text-sm font-semibold text-white">
              {r.titulo}
            </motion.div>
            <div className="flex gap-2">
              {r.cartas.map((t, i) => (
                <motion.div
                  key={i}
                  initial={{ rotateY: 180, scale: 0.5, y: -60 }}
                  animate={{ rotateY: 0, scale: 1, y: 0 }}
                  exit={{ y: 220, scale: 0.4, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 16, delay: i * 0.12 }}
                  style={{ transformStyle: 'preserve-3d' }}
                >
                  <div className="flex flex-col items-center gap-1">
                    <CartaPoo t={t} ancho={w} luz={esBomba(t) ? 'rgba(239,68,68,.9)' : 'rgba(255,255,255,.5)'} />
                    {r.cartas.length > 1 && <span className="text-[11px] font-bold text-white/80">{ordinal(i)}</span>}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Las manchas marrones de la Diarrea */
function Salpicones({ lista }: { lista: Salpicon[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[38] overflow-hidden">
      <AnimatePresence>
        {lista.map((m) => (
          <motion.svg
            key={m.k}
            viewBox="0 0 60 60"
            className="absolute"
            style={{ left: `${m.x}%`, top: `${m.y}%`, width: 70 * m.s, height: 70 * m.s, marginLeft: -35 * m.s, marginTop: -35 * m.s }}
            initial={{ scale: 0, rotate: m.r, opacity: 0.95 }}
            animate={{ scale: [0, 1.25, 1], opacity: [0.95, 0.95, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2, times: [0, 0.12, 1], ease: 'easeOut' }}
          >
            <g fill="#7A4A1F">
              <circle cx="30" cy="30" r="15" />
              <circle cx="16" cy="18" r="7" />
              <circle cx="44" cy="17" r="6" />
              <circle cx="46" cy="42" r="7" />
              <circle cx="15" cy="43" r="6" />
              <circle cx="6" cy="30" r="3" />
              <circle cx="55" cy="29" r="3.5" />
              <circle cx="30" cy="5" r="3" />
              <circle cx="31" cy="55" r="2.5" />
            </g>
            <ellipse cx="25" cy="24" rx="5" ry="2.5" fill="#fff" opacity=".18" />
          </motion.svg>
        ))}
      </AnimatePresence>
    </div>
  )
}

/** Rayo del Retortijón, apagón, nube de la Bomba fétida */
function Destellos({ d }: { d: { k: number; t: Destello } | null }) {
  return (
    <AnimatePresence>
      {d?.t === 'rayo' && (
        <motion.div
          key={d.k}
          className="pointer-events-none absolute inset-0 z-[37] rounded-xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.9, 0, 0.7, 0], backgroundColor: ['#ffffff', '#ffffff', '#a855f7', '#ffffff', '#a855f7'] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, times: [0, 0.1, 0.3, 0.4, 1] }}
        />
      )}
      {d?.t === 'apagon' && (
        <motion.div
          key={d.k}
          className="pointer-events-none absolute inset-0 z-[37] bg-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.92, 0.25, 0.95, 0.4, 0] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.3, times: [0, 0.15, 0.3, 0.45, 0.75, 1] }}
        />
      )}
      {d?.t === 'fetida' && (
        <motion.div key={d.k} className="pointer-events-none absolute inset-0 z-[37] overflow-hidden" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
          {/* Cada nube va en una franja del ancho de la mesa que se desplaza con transform (el % de x es del ancho de la franja): sin `left` ni `blur`, que en el móvil se repintan en cada fotograma */}
          {Array.from({ length: 9 }, (_, i) => (
            <motion.div
              key={i}
              className="absolute inset-x-0"
              style={{ top: `${8 + ((i * 37) % 80)}%`, willChange: 'transform, opacity' }}
              initial={{ x: `${-20 + (i % 4) * 8}%`, opacity: 0 }}
              animate={{ x: `${60 + (i % 3) * 15}%`, opacity: [0, 0.9, 0] }}
              transition={{ duration: 1.8, delay: i * 0.06, ease: 'easeOut' }}
            >
              <div
                className="rounded-full"
                style={{ transform: 'translateX(-30%)', width: 150 + (i % 3) * 60, height: 110 + (i % 2) * 50, background: 'radial-gradient(closest-side, rgba(163,230,53,.5), rgba(163,230,53,.28) 55%, rgba(163,230,53,0))' }}
              />
            </motion.div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Tirar de la cadena: un remolino de agua sobre el mazo */
function Remolino() {
  return (
    <motion.div
      className="pointer-events-none absolute -inset-4 rounded-full"
      style={{ background: 'conic-gradient(from 0deg, rgba(56,189,248,.0), rgba(56,189,248,.75), rgba(224,242,254,.9), rgba(56,189,248,.0) 70%)' }}
      initial={{ scale: 1.6, rotate: 0, opacity: 0 }}
      animate={{ scale: [1.6, 1, 0.1], rotate: 900, opacity: [0, 1, 0] }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.4, ease: 'easeIn' }}
    />
  )
}

/** Apagón: la mesa a oscuras, con una linterna que sigue al ratón (en el móvil, sobre tu mano) */
function Linterna({ activa, sigueAlRaton }: { activa: boolean; sigueAlRaton: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!activa || !sigueAlRaton) return
    const capa = ref.current
    const padre = capa?.parentElement
    if (!capa || !padre) return
    const mover = (ev: PointerEvent) => {
      // La mesa puede ir escalada (en el ordenador llena la pantalla): de píxeles de la ventana a píxeles de la mesa
      const r = padre.getBoundingClientRect()
      const k = padre.offsetWidth ? r.width / padre.offsetWidth : 1
      capa.style.setProperty('--x', `${(ev.clientX - r.left) / k}px`)
      capa.style.setProperty('--y', `${(ev.clientY - r.top) / k}px`)
    }
    padre.addEventListener('pointermove', mover)
    return () => padre.removeEventListener('pointermove', mover)
  }, [activa, sigueAlRaton])
  return (
    <AnimatePresence>
      {activa && (
        <motion.div
          ref={ref}
          className="pointer-events-none absolute inset-0 z-[12] rounded-xl"
          style={{ background: 'radial-gradient(circle at var(--x, 50%) var(--y, 80%), rgba(0,0,0,0) 0, rgba(0,0,0,.08) 80px, rgba(2,6,14,.84) 170px)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-slate-200">
            <Moon className="h-3 w-3" /> Apagón: juegas a oscuras
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

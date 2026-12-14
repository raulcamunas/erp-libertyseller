'use client'

import { type CSSProperties, useEffect, useMemo, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { fuerza, ganaLaBaza, idDe, nombreDeCarta, PALOS, valor, type Carta, type Palo, type VistaDePartida } from '@/lib/juegos/brisca'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { Naipe, SimboloDePalo } from './Naipe'
import { useAncho } from './efectos'
import { useApaisado } from './pantalla'
import { useManoViva } from './mano'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/**
 * LA MESA DE LA BRISCA (Raúl contra Mario). La partida está en el servidor (lib/juegos/mesa-servidor.ts con las reglas de lib/juegos/brisca.ts):
 * aquí se pinta lo que ve cada uno y se manda lo que juega.
 */

const ORDEN_PALO: Record<Palo, number> = Object.fromEntries(PALOS.map((p, i) => [p, i])) as Record<Palo, number>

export function MesaDeBrisca() {
  const mesa = useMesa<VistaDePartida>('brisca')
  return (
    <MarcoDeJuego
      juego="brisca"
      mesa={mesa}
      reglas={<ReglasDeLaBrisca />}
      portada={
        <div className="flex -space-x-6">
          {(['oros', 'copas', 'espadas', 'bastos'] as Palo[]).map((palo, i) => (
            <Naipe key={palo} carta={{ palo, n: 1 }} ancho={78} style={{ transform: `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 6}px)` }} />
          ))}
        </div>
      }
      finalExtra={(p) =>
        p.resultado && (
          <div className="text-sm tabular-nums text-white/75">
            {mesa.e?.nombres[p.yo]} {p.resultado[0]} · {p.resultado[1]} {mesa.e?.nombres[p.yo === 0 ? 1 : 0]} · {p.misBazas} bazas tuyas, {p.susBazas} suyas
          </div>
        )
      }
    >
      {(p) => <Tapete p={p} nombres={(mesa.e?.nombres ?? ['', '']) as [string, string]} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function ReglasDeLaBrisca() {
  return (
    <>
      <p>
        <b>Brisca a dos.</b> Tres cartas cada uno; la muestra marca el <b>triunfo</b> y es la última del mazo. El que sale echa una carta y el otro la que quiera (no hay que asistir). Gana la carta
        más alta del palo de salida, salvo que haya triunfo: entonces gana el triunfo. Quien gana la baza roba primero y sale. Orden: as, tres, rey, caballo, sota, 7, 6, 5, 4, 2.
      </p>
      <p>
        Puntos: as 11, tres 10, rey 4, caballo 3, sota 2 (120 en total). Gana quien pasa de 60. Los puntos no se ven hasta el final: hay que llevar la cuenta. En tu turno, y mientras quede mazo, el{' '}
        <b>7 de triunfo</b> cambia la muestra si es as, tres o figura, y el <b>2 de triunfo</b> si es del 4 al 7.
      </p>
    </>
  )
}

/** Echar una carta ya, sin esperar al servidor: sale de la mano y cae en la mesa (el servidor contesta lo mismo un momento después) */
function preverBrisca(carta: Carta) {
  return (v: VistaDePartida): VistaDePartida => {
    const resto = v.miMano.filter((c) => idDe(c) !== idDe(carta))
    if (resto.length === v.miMano.length) return v
    return { ...v, miMano: resto, mesa: [...v.mesa, { jugador: v.yo, carta }], turno: v.mesa.length === 0 ? (v.yo === 0 ? 1 : 0) : v.turno, puedoCambiar: null }
  }
}

function Tapete({
  p,
  nombres,
  enviando,
  hacer,
}: {
  p: VistaDePartida
  nombres: [string, string]
  enviando: boolean
  hacer: (c: Record<string, unknown>, prever?: (v: VistaDePartida) => VistaDePartida) => Promise<boolean>
}) {
  const yo = p.yo
  const el = yo === 0 ? 1 : 0
  const miNombre = nombres[yo]
  const suNombre = nombres[el]
  const meToca = !p.terminada && p.turno === yo && p.mesa.length < 2

  // Tu mano ordenada por palo y fuerza; el triunfo al final
  const miMano = useMemo(() => {
    if (!p) return []
    const t = p.triunfo
    return [...p.miMano].sort((a, b) => (a.palo === t ? 1 : 0) - (b.palo === t ? 1 : 0) || ORDEN_PALO[a.palo] - ORDEN_PALO[b.palo] || fuerza(b) - fuerza(a))
  }, [p])

  // Pasar el dedo o el ratón por la mano levanta las cartas; tocar una la echa
  const mano = useManoViva()
  const echar = (c: Carta) => void hacer({ accion: 'jugar', carta: idDe(c) }, preverBrisca(c))

  // Con las dos cartas en la mesa: cuál se lleva la baza
  const ganadoraEnMesa = p && p.mesa.length === 2 ? p.mesa[ganaLaBaza(p.mesa[0].carta, p.mesa[1].carta, p.triunfo)] : null

  const estadoTexto = p.terminada
    ? 'Partida terminada.'
    : ganadoraEnMesa
      ? `${ganadoraEnMesa.jugador === yo ? 'Te llevas' : `${suNombre} se lleva`} la baza${valor(p.mesa[0].carta) + valor(p.mesa[1].carta) ? ` (+${valor(p.mesa[0].carta) + valor(p.mesa[1].carta)})` : ''}`
      : meToca
        ? p.mesa.length === 1
          ? `Te toca: ${suNombre} ha echado ${nombreDeCarta(p.mesa[0].carta).toLowerCase()}`
          : 'Te toca salir'
        : `Le toca a ${suNombre}`

  // A la medida de la pantalla: en el móvil todo un poco más pequeño y la baza arriba del todo
  const ap = useApaisado()
  const caja = useRef<HTMLDivElement>(null)
  const k = Math.max(0.66, Math.min(1, useAncho(caja) / 720))
  const z = (n: number) => Math.round(n * k)

  // Suena cada carta que cae en la mesa
  const enMesaAntes = useRef<number | null>(null)
  useEffect(() => {
    const antes = enMesaAntes.current
    enMesaAntes.current = p.mesa.length
    if (antes !== null && p.mesa.length > antes) sonar('carta')
  }, [p.mesa.length])

  // EN EL MÓVIL TUMBADO: a la izquierda el mazo, el triunfo y la última baza; en medio el otro, la baza y tu mano; a la derecha quién es quién
  if (ap.si) {
    const q = (n: number) => Math.round(n * Math.min(1.25, ap.alto / 378))
    return (
      <div className="relative flex h-full w-full gap-2">
        <div className="flex shrink-0 flex-col justify-center gap-3" style={{ width: q(150) }}>
          <div className="relative" style={{ width: q(130), height: q(96) }}>
            {p.muestra && (
              <div className="absolute" style={{ left: q(40), top: q(18), transform: 'rotate(90deg)' }} title={`Muestra: ${nombreDeCarta(p.muestra)}`}>
                <Naipe carta={p.muestra} ancho={q(56)} />
              </div>
            )}
            {p.enMazo > 1 && (
              <div className="absolute left-0" style={{ top: q(4) }}>
                {[2, 1, 0].map((n) => (
                  <div key={n} className="absolute" style={{ left: n * 1.5, top: -n * 1.5 }}>
                    <Naipe bocaAbajo ancho={q(56)} />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="text-xs text-white/75">
            <div className="flex items-center gap-1.5">
              Triunfo <SimboloDePalo palo={p.triunfo} tamano={16} /> <b className="capitalize text-white">{p.triunfo}</b>
            </div>
            <div className="mt-1 tabular-nums">{p.enMazo === 0 ? 'Sin mazo' : `${p.enMazo} en el mazo`}</div>
          </div>
          {p.ultimaBaza && (
            <div className="rounded-xl bg-black/20 px-2.5 py-2 text-[11px] text-white/75" title="La última baza que se ha recogido">
              <div className="mb-1.5">
                Última: <b className="text-white">{p.ultimaBaza.gana === yo ? 'tuya' : suNombre}</b>
                {p.ultimaBaza.puntos > 0 && <span className="tabular-nums"> · +{p.ultimaBaza.puntos}</span>}
              </div>
              <div className="flex gap-1.5">
                {p.ultimaBaza.cartas.map((j) => (
                  <Naipe key={idDe(j.carta)} carta={j.carta} ancho={q(32)} />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-center justify-between">
          <div className="flex items-start justify-center" style={{ height: q(80) }}>
            <AnimatePresence initial={false}>
              {Array.from({ length: p.cartasDelOtro }, (_, i) => (
                <motion.div
                  key={`su-${i}`}
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 30 }}
                  style={{ marginLeft: i ? -12 : 0, rotate: (i - (p.cartasDelOtro - 1) / 2) * -5 }}
                >
                  <Naipe bocaAbajo ancho={q(48)} de="suyo" />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <div className="relative flex items-center justify-center gap-3" style={{ height: q(112) }}>
            <AnimatePresence>
              {p.mesa.map((j) => (
                <motion.div
                  key={idDe(j.carta)}
                  initial={{ opacity: 0, y: j.jugador === yo ? 90 : -90, rotate: j.jugador === yo ? 6 : -6, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, rotate: j.jugador === yo ? 3 : -3, scale: 1 }}
                  exit={{ opacity: 0, y: ganadoraEnMesa?.jugador === yo || p.ultimaBaza?.gana === yo ? 120 : -120, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                >
                  <Naipe carta={j.carta} ancho={q(70)} luz={ganadoraEnMesa && idDe(ganadoraEnMesa.carta) === idDe(j.carta) ? 'rgba(250,204,21,.85)' : undefined} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <div className="text-center text-sm font-medium text-white" aria-live="polite">
            {estadoTexto}
          </div>
          <div className="flex items-end justify-center gap-2" {...mano.contenedor} style={{ height: q(128), ...mano.contenedor.style }}>
            <AnimatePresence initial={false}>
              {miMano.map((c, i) => (
                <CartaDeMiMano
                  key={idDe(c)}
                  i={i}
                  estilo={mano.levantar(i, q(78) * 1.5, meToca && !enviando)}
                  carta={c}
                  ancho={q(78)}
                  activa={meToca && !enviando}
                  triunfo={p.triunfo}
                  onEchar={() => echar(c)}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end justify-between py-1" style={{ width: q(150) }}>
          <EtiquetaJugador nombre={suNombre} extra={`${p.susBazas} ${p.susBazas === 1 ? 'baza' : 'bazas'}`} leToca={!p.terminada && p.turno === el && p.mesa.length < 2} />
          <div className="flex flex-col items-end gap-2">
            {p.puedoCambiar && (
              <button
                type="button"
                disabled={enviando}
                onClick={() => void hacer({ accion: 'cambiar' })}
                className="rounded-lg border border-amber-300/50 bg-amber-300/15 px-3 py-1.5 text-xs font-medium text-amber-100 disabled:opacity-50"
              >
                Cambiar el {p.puedoCambiar.n} por la muestra
              </button>
            )}
            <EtiquetaJugador nombre={`${miNombre} (tú)`} extra={`${p.misBazas} ${p.misBazas === 1 ? 'baza' : 'bazas'}`} leToca={meToca} soyYo />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div ref={caja} className="flex min-h-[500px] flex-col justify-between gap-3 sm:min-h-[520px] sm:gap-4">
      {/* Arriba, el otro */}
      <div className="flex flex-col items-center gap-2">
        <EtiquetaJugador nombre={suNombre} extra={`${p.susBazas} ${p.susBazas === 1 ? 'baza' : 'bazas'}`} leToca={!p.terminada && p.turno === el && p.mesa.length < 2} />
        <div className="flex items-start justify-center" style={{ height: z(96) }}>
          <AnimatePresence initial={false}>
            {Array.from({ length: p.cartasDelOtro }, (_, i) => (
              <motion.div
                key={`su-${i}`}
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                style={{ marginLeft: i ? -14 : 0, rotate: (i - (p.cartasDelOtro - 1) / 2) * -5 }}
              >
                <Naipe bocaAbajo ancho={z(60)} de="suyo" />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* En medio: el mazo con la muestra, la baza y la última baza */}
      <div className="grid grid-cols-2 items-center gap-3 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative shrink-0" style={{ width: z(146), height: z(108) }}>
            {p.muestra && (
              <div className="absolute" style={{ left: z(46), top: z(22), transform: 'rotate(90deg)' }} title={`Muestra: ${nombreDeCarta(p.muestra)}`}>
                <Naipe carta={p.muestra} ancho={z(64)} />
              </div>
            )}
            {p.enMazo > 1 && (
              <div className="absolute left-0" style={{ top: z(6) }}>
                {[2, 1, 0].map((n) => (
                  <div key={n} className="absolute" style={{ left: n * 1.5, top: -n * 1.5 }}>
                    <Naipe bocaAbajo ancho={z(64)} />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="text-xs text-white/75">
            <div className="flex items-center gap-1.5">
              Triunfo <SimboloDePalo palo={p.triunfo} tamano={16} /> <b className="capitalize text-white">{p.triunfo}</b>
            </div>
            <div className="mt-1 tabular-nums">{p.enMazo === 0 ? 'Sin mazo' : `${p.enMazo} en el mazo`}</div>
          </div>
        </div>

        <div className="relative order-first col-span-2 flex items-center justify-center gap-3 justify-self-center sm:order-none sm:col-span-1" style={{ height: z(150), width: z(220) }}>
          <AnimatePresence>
            {p.mesa.map((j) => (
              <motion.div
                key={idDe(j.carta)}
                initial={{ opacity: 0, y: j.jugador === yo ? 90 : -90, rotate: j.jugador === yo ? 6 : -6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, rotate: j.jugador === yo ? 3 : -3, scale: 1 }}
                exit={{ opacity: 0, y: ganadoraEnMesa?.jugador === yo || p.ultimaBaza?.gana === yo ? 120 : -120, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              >
                <Naipe carta={j.carta} ancho={z(84)} luz={ganadoraEnMesa && idDe(ganadoraEnMesa.carta) === idDe(j.carta) ? 'rgba(250,204,21,.85)' : undefined} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="flex justify-end">
          {p.ultimaBaza && (
            <div className="rounded-xl bg-black/20 px-3 py-2 text-xs text-white/75" title="La última baza que se ha recogido">
              <div className="mb-1.5">
                Última baza: <b className="text-white">{p.ultimaBaza.gana === yo ? 'tuya' : suNombre}</b>
                {p.ultimaBaza.puntos > 0 && <span className="tabular-nums"> · +{p.ultimaBaza.puntos}</span>}
              </div>
              <div className="flex gap-1.5">
                {p.ultimaBaza.cartas.map((j) => (
                  <Naipe key={idDe(j.carta)} carta={j.carta} ancho={z(40)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Abajo, tú */}
      <div className="flex flex-col items-center gap-2">
        <div className="text-sm font-medium text-white" aria-live="polite">
          {estadoTexto}
        </div>
        <div className="flex items-end justify-center gap-2 sm:gap-3" {...mano.contenedor} style={{ minHeight: z(150), ...mano.contenedor.style }}>
          <AnimatePresence initial={false}>
            {miMano.map((c, i) => (
              <CartaDeMiMano
                key={idDe(c)}
                i={i}
                estilo={mano.levantar(i, z(92) * 1.5, meToca && !enviando)}
                carta={c}
                ancho={z(92)}
                activa={meToca && !enviando}
                triunfo={p.triunfo}
                onEchar={() => echar(c)}
              />
            ))}
          </AnimatePresence>
        </div>
        <div className="flex min-h-[34px] flex-wrap items-center justify-center gap-3">
          <EtiquetaJugador nombre={`${miNombre} (tú)`} extra={`${p.misBazas} ${p.misBazas === 1 ? 'baza' : 'bazas'}`} leToca={meToca} soyYo />
          {p.puedoCambiar && (
            <button
              type="button"
              disabled={enviando}
              onClick={() => void hacer({ accion: 'cambiar' })}
              className="rounded-lg border border-amber-300/50 bg-amber-300/15 px-3 py-1 text-xs font-medium text-amber-100 hover:bg-amber-300/25 disabled:opacity-50"
            >
              Cambiar el {p.puedoCambiar.n} por la muestra
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** Una carta de tu mano: entra desde el mazo, se levanta al pasar el ratón o el dedo (estilo de useManoViva) y al tocarla se echa */
function CartaDeMiMano({ carta, ancho, activa, triunfo, onEchar, i, estilo }: { carta: Carta; ancho: number; activa: boolean; triunfo: Palo; onEchar: () => void; i: number; estilo: CSSProperties }) {
  return (
    <motion.button
      type="button"
      layout="position"
      data-mano={i}
      initial={{ opacity: 0, y: -60, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -90, scale: 0.92, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      aria-disabled={!activa}
      onClick={() => activa && onEchar()}
      title={activa ? `Echar ${nombreDeCarta(carta).toLowerCase()}` : nombreDeCarta(carta)}
      className={`rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${activa ? 'cursor-pointer' : 'cursor-default'}`}
    >
      <div style={estilo}>
        <Naipe carta={carta} ancho={ancho} luz={carta.palo === triunfo ? 'rgba(242,98,18,.55)' : undefined} style={activa ? undefined : { opacity: 0.88 }} />
      </div>
    </motion.button>
  )
}

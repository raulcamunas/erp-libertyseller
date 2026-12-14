'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { Coins, LifeBuoy } from 'lucide-react'
import { toast } from 'sonner'
import { COMPRA_MAX, COMPRA_MIN, ESTACA_POR_DEFECTO, ESTACAS, idCartaF, miles, MONTONES_PRACTICA, type CartaF, type VistaPoker } from '@/lib/juegos/poker'
import type { Asiento } from '@/lib/juegos/comun'
import { RESCATE, UMBRAL_DE_RESCATE } from '@/lib/juegos/catalogo'
import { NumeroAnimado, useAncho } from './efectos'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { useApaisado } from './pantalla'
import { useManoViva } from './mano'
import { NaipeFrances } from './NaipeFrances'
import { FichaDePoker, MontonDeFichas, PilaDeFichasDe, useAspecto, type DeQuien, equipoDe } from './aspecto'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/**
 * LA MESA DEL PÓKER (Texas Hold'em de 2 a 6, partida de dinero). Las reglas en lib/juegos/poker.ts; aquí se pinta y se apuesta.
 * Cada uno se sienta con fichas de su banca (que se guarda entre sesiones), recompra si se queda sin nada y se levanta cuando quiere: lo que tenga
 * delante vuelve a la banca.
 */
export function MesaDePoker() {
  const mesa = useMesa<VistaPoker>('poker')
  const p = mesa.e?.partida
  const sentado = Boolean(p && p.sentado[p.yo])
  const quedan = p ? p.sentado.filter(Boolean).length : 0
  const nombres: readonly string[] = mesa.e?.nombres ?? []
  const banca: readonly number[] = mesa.e?.banca ?? []
  return (
    <MarcoDeJuego
      juego="poker"
      mesa={mesa}
      reglas={<ReglasDelPoker />}
      alto={600}
      rendirse={sentado ? { etiqueta: 'Levantarse', confirmar: p && p.mano > 0 ? (quedan <= 2 ? '¿Seguro? Se acaba la sesión' : '¿Seguro? Te llevas lo tuyo y la mesa sigue sin ti') : '¿Seguro? Te vas de la mesa' } : null}
      otraEtiqueta="Otra sesión"
      portada={<Portada />}
      empezar={(nueva, enviando) =>
        mesa.maquina ? (
          <EmpezarPractica nueva={nueva} enviando={enviando} />
        ) : (
          <ElegirCiegas onElegir={(estaca) => nueva({ estaca })} enviando={enviando} banca={mesa.e?.banca[mesa.e.yo] ?? 0} boton="Abrir la mesa" />
        )
      }
      finalExtra={(v) => <FinalDeSesion p={v} nombres={nombres} />}
    >
      {(v) => <Mesa p={v} nombres={nombres} banca={banca} enviando={mesa.enviando} hacer={mesa.hacer} practica={mesa.maquina} />}
    </MarcoDeJuego>
  )
}

function Portada() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex -space-x-5">
        {(['picas', 'corazones', 'diamantes', 'treboles'] as const).map((palo, i) => (
          <motion.div
            key={palo}
            initial={{ rotate: 0, y: 30, opacity: 0 }}
            animate={{ rotate: (i - 1.5) * 9, y: Math.abs(i - 1.5) * 6, opacity: 1 }}
            transition={{ delay: i * 0.08, type: 'spring', stiffness: 200, damping: 14 }}
          >
            <NaipeFrances carta={{ palo, r: 14 }} ancho={70} />
          </motion.div>
        ))}
      </div>
      {/* Montones de fichas del casino */}
      <div className="flex items-end gap-3">
        <MontonDeFichas n={2_400} tam={20} />
        <PilaDeFichas n={6} tam={22} />
        <MontonDeFichas n={36_000} tam={20} />
      </div>
    </div>
  )
}

function ReglasDelPoker() {
  return (
    <>
      <p>
        <b>Texas Hold&apos;em de 2 a 6, con dinero de mentira.</b> Cada uno tiene una <b>banca</b> de fichas que se guarda de una sesión a otra (empezáis con 10.000). Al abrir la mesa se eligen
        las ciegas; cada uno se sienta con lo que quiera de su banca (entre {COMPRA_MIN} y {COMPRA_MAX} ciegas grandes) y se reparte cuando estáis todos. Si te quedas sin fichas, recompras (y entras
        en la mano siguiente) o te levantas. El que se levanta se lleva a la banca lo que tenga delante y ya no vuelve a esa sesión; cuando solo queda uno, se acaba y gana la sesión quien más ha
        sacado.
      </p>
      <p>
        El <b>botón</b> (la D) va pasando de uno a otro. A dos, el botón pone la ciega pequeña y el otro la grande; a más, la pequeña la pone el de después del botón y la grande el siguiente. Dos
        cartas para cada uno y cinco comunes: el flop (3), el turn (1) y el river (1). En tu turno: <b>pasar</b>, <b>igualar</b>, <b>subir</b> o <b>retirarte</b>. Gana el bote quien queda sin
        retirarse o quien tiene la mejor jugada de cinco cartas. De más a menos: escalera de color, póker, full, color, escalera, trío, doble pareja, pareja y carta alta. Si alguien va con todo y
        tiene menos que los demás, solo puede ganar de cada uno lo que ha puesto él: lo de más se juega aparte entre los otros.
      </p>
      <p>
        Si alguno se queda casi sin nada en la banca, en la sala hay un <b>rescate</b> de {miles(RESCATE)} fichas una vez al día (también desde la mesa). Contra la máquina se juega con fichas de
        práctica: eliges el montón con el que empiezas cada sesión. Si uno no está, la mano espera: le llega el aviso y juega cuando pueda.
      </p>
    </>
  )
}

/** Las ciegas para abrir la mesa */
/** Contra la máquina: con qué montón de práctica empiezas la sesión y en qué mesa */
function EmpezarPractica({ nueva, enviando }: { nueva: (opciones?: Record<string, unknown>) => void; enviando: boolean }) {
  const [monton, setMonton] = useState(MONTONES_PRACTICA[0])
  const ap = useApaisado()
  return (
    <div className={`flex flex-col items-center ${ap.si ? 'gap-1.5' : 'gap-3'}`}>
      <div className={`${ap.si ? 'text-[11px]' : 'text-xs'} text-white/70`}>¿Con cuántas fichas de práctica empiezas?</div>
      <div className={`grid w-full grid-cols-4 ${ap.si ? 'max-w-[320px] gap-1' : 'max-w-[360px] gap-1.5'}`}>
        {MONTONES_PRACTICA.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMonton(m)}
            className={`flex items-center justify-center gap-1 rounded-xl px-1 transition ${ap.si ? 'flex-row py-1' : 'flex-col justify-end pb-1.5 pt-2'} ${monton === m ? 'bg-white text-black shadow-lg' : 'bg-black/25 text-white hover:bg-black/40'}`}
          >
            <div className={`flex items-end ${ap.si ? 'h-[22px]' : 'h-[40px]'}`}>
              <MontonDeFichas n={m} tam={ap.si ? 9 : 13} max={ap.si ? 2 : 4} />
            </div>
            <span className="text-[11px] font-bold tabular-nums">{m >= 1_000_000 ? '1 millón' : miles(m)}</span>
          </button>
        ))}
      </div>
      <ElegirCiegas banca={monton} enviando={enviando} boton="Abrir la mesa" onElegir={(estaca) => nueva({ estaca, monton })} />
    </div>
  )
}

function ElegirCiegas({ onElegir, enviando, banca, boton }: { onElegir: (estaca: number) => void; enviando: boolean; banca: number; boton: string }) {
  const [estaca, setEstaca] = useState(ESTACA_POR_DEFECTO)
  // En el móvil tumbado, más compacto: que el botón de abrir quepa sin tener que deslizar
  const ap = useApaisado()
  // Si con la banca (o el montón) no llega para la mesa elegida, la más alta que sí
  useEffect(() => {
    setEstaca((e) => {
      if (banca >= ESTACAS[e][1] * COMPRA_MIN) return e
      for (let i = e; i >= 0; i--) if (banca >= ESTACAS[i][1] * COMPRA_MIN) return i
      return 0
    })
  }, [banca])
  return (
    <div className={`flex flex-col items-center ${ap.si ? 'gap-1.5' : 'gap-3'}`}>
      <div className={`${ap.si ? 'text-[11px]' : 'text-xs'} text-white/70`}>
        Tu banca: <b className="tabular-nums text-white">{miles(banca)}</b> fichas · elige las ciegas
      </div>
      <div className={`flex flex-wrap justify-center ${ap.si ? 'max-w-[420px] gap-1' : 'gap-2'}`}>
        {ESTACAS.map(([pq, gr], i) => {
          const llega = banca >= gr * COMPRA_MIN
          return (
            <button
              key={i}
              type="button"
              onClick={() => setEstaca(i)}
              disabled={!llega}
              title={`Te sientas con ${miles(gr * COMPRA_MIN)}–${miles(gr * COMPRA_MAX)}`}
              className={`flex flex-col items-center transition disabled:opacity-35 ${ap.si ? 'rounded-lg px-2 py-1 text-xs' : 'rounded-xl px-3 py-2 text-sm'} ${estaca === i ? 'bg-white text-black shadow-lg' : 'bg-black/25 text-white hover:bg-black/40'}`}
            >
              <span className="font-semibold tabular-nums">
                {pq}/{gr}
              </span>
              {!ap.si && (
                <span className={`text-[10px] tabular-nums ${estaca === i ? 'text-black/60' : 'text-white/55'}`}>
                  {miles(gr * COMPRA_MIN)}–{miles(gr * COMPRA_MAX)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {ap.si && (
        <div className="text-[10px] tabular-nums text-white/55">
          Te sientas con {miles(ESTACAS[estaca][1] * COMPRA_MIN)}–{miles(ESTACAS[estaca][1] * COMPRA_MAX)}
        </div>
      )}
      <button
        type="button"
        disabled={enviando}
        onClick={() => onElegir(estaca)}
        className={`rounded-xl bg-[var(--ls-acc)] font-semibold text-white shadow-lg transition-transform hover:scale-[1.03] disabled:opacity-50 ${ap.si ? 'px-5 py-2 text-sm' : 'px-6 py-2.5 text-sm'}`}
      >
        {boton}
      </button>
    </div>
  )
}

/** Una pila de fichas dibujada, con las fichas que lleve cada uno */
function PilaDeFichas({ n, tam = 26, de = 'mio' }: { n: number; tam?: number; de?: DeQuien }) {
  return <PilaDeFichasDe n={n} id={equipoDe(useAspecto(), de).fichas} tam={tam} />
}

function Ficha({ tam = 16, de = 'mio' }: { tam?: number; de?: DeQuien }) {
  return <FichaDePoker tam={tam} id={equipoDe(useAspecto(), de).fichas} />
}

function Fichas({ n, grande, hacia, de }: { n: number; grande?: boolean; hacia?: 'arriba' | 'abajo' | null; de?: DeQuien }) {
  if (n <= 0) return <div className={grande ? 'h-8' : 'h-6'} />
  return (
    <motion.div
      key={hacia ? 'cobro' : 'apuesta'}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={hacia ? { scale: [1, 1.15, 0.6], opacity: [1, 1, 0], y: hacia === 'abajo' ? [0, -8, 230] : [0, 8, -230] } : { scale: 1, opacity: 1 }}
      transition={hacia ? { duration: 1.1, delay: 1.4, times: [0, 0.25, 1], ease: 'easeIn' } : { type: 'spring', stiffness: 380, damping: 16 }}
      className={`flex items-center gap-1.5 rounded-full bg-black/40 py-0.5 pl-1 pr-2.5 font-semibold tabular-nums text-white ${grande ? 'text-base' : 'text-xs'}`}
    >
      <Ficha tam={grande ? 22 : 16} de={de} />
      <NumeroAnimado valor={n} />
    </motion.div>
  )
}

/** Los sonidos de la mesa: repartir, salen cartas, fichas al bote */
function useSonidosDePoker(p: VistaPoker) {
  const antes = useRef<{ mano: number; comunes: number; apuestas: number } | null>(null)
  const apuestas = p.apuestas.reduce((t, x) => t + x, 0) + p.bote
  useEffect(() => {
    const ahora = { mano: p.mano, comunes: p.comunes.length, apuestas }
    const a = antes.current
    antes.current = ahora
    if (!a) return
    if (ahora.mano !== a.mano) sonar('barajar')
    else if (ahora.comunes > a.comunes) sonar('carta')
    else if (ahora.apuestas > a.apuestas) sonar('ficha')
  }, [p.mano, p.comunes.length, apuestas])
}

function Mesa({
  p,
  nombres,
  banca,
  enviando,
  hacer,
  practica = false,
}: {
  p: VistaPoker
  nombres: readonly string[]
  banca: readonly number[]
  enviando: boolean
  hacer: (c: Record<string, unknown>) => Promise<boolean>
  /** Contra la máquina: fichas de práctica (sin rescate; se empieza otra sesión con otro montón) */
  practica?: boolean
}) {
  const caja = useRef<HTMLDivElement>(null)
  const ancho = useAncho(caja)
  const ap = useApaisado()
  useSonidosDePoker(p)
  const yo = p.yo
  const hayMano = p.mano > 0 && p.fase !== 'espera'
  const quieto = p.fase === 'espera' || p.fase === 'fin'
  // Sin fichas y sin mano en juego (o enseñando la que acabo de perder): recomprar. A más de dos, también con la mano de los demás en marcha
  const sinFichas = p.sentado[yo] && p.fichas[yo] === 0 && !p.terminada && (quieto || (p.n > 2 && !p.enMano[yo]))
  const sitios = p.sentado.map((_, i) => i)
  const faltan = p.mano === 0 ? sitios.filter((j) => !p.sentado[j] && !p.fuera[j]) : []
  // Con la sesión empezada, quien se ha quedado sin nada y para la mesa (sin él no hay dos con fichas)
  const conFichas = sitios.filter((j) => p.sentado[j] && p.fichas[j] > 0)
  const atascados = p.mano > 0 && quieto && conFichas.length < 2 ? sitios.filter((j) => j !== yo && p.sentado[j] && p.fichas[j] === 0) : []
  const quien = (js: number[]) => (js.length === 1 ? (nombres[js[0]] ?? '') : `${js.slice(0, -1).map((j) => nombres[j]).join(', ')} y ${nombres[js[js.length - 1]]}`)

  let contenido: ReactNode
  if (p.fuera[yo] && !p.terminada)
    contenido = (
      <div className={ap.si ? 'relative h-full' : 'flex flex-col gap-2'}>
        <Tapete p={p} nombres={nombres} enviando={enviando} hacer={hacer} ancho={ancho} banca={ap.si ? banca : undefined} />
        <p className={ap.si ? 'absolute left-1/2 top-0 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3 py-1 text-xs text-white/85' : 'text-center text-sm text-white/75'}>
          Te has levantado: la mesa sigue sin ti
        </p>
      </div>
    )
  else if (!p.sentado[yo]) contenido = <Sentarse p={p} banca={banca[yo] ?? 0} nombres={nombres} enviando={enviando} hacer={hacer} practica={practica} />
  else if (sinFichas)
    contenido = ap.si ? (
      <div className="grid h-full place-items-center">
        <Recomprar p={p} banca={banca[yo] ?? 0} enviando={enviando} hacer={hacer} practica={practica} />
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        {hayMano && (p.resultado || p.n > 2) && <Tapete p={p} nombres={nombres} enviando={enviando} hacer={hacer} ancho={ancho} />}
        <Recomprar p={p} banca={banca[yo] ?? 0} enviando={enviando} hacer={hacer} practica={practica} />
      </div>
    )
  else if (faltan.length) contenido = <Esperando p={p} nombres={nombres} />
  else if (atascados.length)
    contenido = p.resultado ? (
      ap.si ? (
        <div className="relative h-full">
          <Tapete p={p} nombres={nombres} enviando={enviando} hacer={hacer} ancho={ancho} banca={banca} />
          <p className="absolute left-1/2 top-0 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3 py-1 text-xs text-white/85">
            {quien(atascados)} {atascados.length === 1 ? 'se ha quedado' : 'se han quedado'} sin fichas: esperando a que {atascados.length === 1 ? 'recompre o se levante' : 'recompren o se levanten'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Tapete p={p} nombres={nombres} enviando={enviando} hacer={hacer} ancho={ancho} />
          <p className="text-center text-sm text-white/75">
            {quien(atascados)} {atascados.length === 1 ? 'se ha quedado' : 'se han quedado'} sin fichas: esperando a que {atascados.length === 1 ? 'recompre o se levante' : 'recompren o se levanten'}.
          </p>
        </div>
      )
    ) : (
      <Esperando p={p} nombres={nombres} />
    )
  else contenido = <Tapete p={p} nombres={nombres} enviando={enviando} hacer={hacer} ancho={ancho} banca={banca} />

  // En el móvil tumbado no hay columna al lado: lo justo de la banca va dentro del tapete
  if (ap.si) return <div className="h-full w-full">{contenido}</div>

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px] lg:gap-4">
      <div ref={caja} className="min-w-0">
        {contenido}
      </div>
      <Lateral p={p} nombres={nombres} banca={banca} />
    </div>
  )
}

/** Sentarse: con cuántas fichas de la banca */
function Sentarse({
  p,
  banca,
  nombres,
  enviando,
  hacer,
  practica,
}: {
  p: VistaPoker
  banca: number
  nombres: readonly string[]
  enviando: boolean
  hacer: (c: Record<string, unknown>) => Promise<boolean>
  practica: boolean
}) {
  const otros = p.otros
  const nadie = !p.sentado.some(Boolean)
  const ap = useApaisado()
  const sentados = otros.filter((j) => p.sentado[j])
  const sinSentar = otros.filter((j) => !p.sentado[j])
  const queHay =
    otros.length === 1
      ? p.sentado[otros[0]]
        ? `${nombres[otros[0]]} ya está sentado con ${miles(p.fichas[otros[0]] + p.apuestas[otros[0]])} fichas.`
        : `${nombres[otros[0]]} aún no se ha sentado.`
      : [
          sentados.length ? `Ya sentados: ${sentados.map((j) => `${nombres[j]} (${miles(p.fichas[j] + p.apuestas[j])})`).join(', ')}.` : 'Aún no se ha sentado nadie.',
          sinSentar.length && sentados.length ? `Faltan ${sinSentar.map((j) => nombres[j]).join(', ')}.` : '',
        ]
          .filter(Boolean)
          .join(' ')
  const elegir = (
    <ElegirCantidad
      min={p.compraMin}
      max={p.compraMax}
      banca={banca}
      ciegaGrande={p.ciegas[1]}
      etiqueta="Sentarme con"
      enviando={enviando}
      practica={practica}
      onElegir={(cantidad) => void hacer({ accion: 'sentarse', cantidad })}
    />
  )
  if (ap.si)
    return (
      <div className="flex h-full items-center justify-center gap-8 text-center">
        <div className="flex max-w-[300px] flex-col items-center gap-3">
          <MontonDeFichas n={banca} tam={24} />
          <div>
            <div className="text-lg font-semibold text-white">
              Mesa de {p.ciegas[0]}/{p.ciegas[1]}
            </div>
            <div className="text-sm text-white/70">{queHay}</div>
          </div>
          {nadie && <CambiarCiegas ciegas={p.ciegas} banca={banca} enviando={enviando} hacer={hacer} />}
        </div>
        <div className="flex w-[330px] justify-center">{elegir}</div>
      </div>
    )
  return (
    <div className="flex min-h-[380px] flex-col items-center justify-center gap-5 py-6 text-center">
      <MontonDeFichas n={banca} tam={28} />
      <div>
        <div className="text-lg font-semibold text-white">
          Mesa de {p.ciegas[0]}/{p.ciegas[1]}
        </div>
        <div className="text-sm text-white/70">{queHay}</div>
      </div>
      {elegir}
      {nadie && <CambiarCiegas ciegas={p.ciegas} banca={banca} enviando={enviando} hacer={hacer} />}
    </div>
  )
}

function CambiarCiegas({ ciegas, banca, enviando, hacer }: { ciegas: [number, number]; banca: number; enviando: boolean; hacer: (c: Record<string, unknown>) => Promise<boolean> }) {
  const [abierto, setAbierto] = useState(false)
  if (!abierto)
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-xs text-white/60 underline-offset-2 hover:text-white hover:underline">
        ¿Otras ciegas? Ahora son {ciegas[0]}/{ciegas[1]}
      </button>
    )
  return <ElegirCiegas banca={banca} enviando={enviando} boton="Cambiar la mesa" onElegir={(estaca) => void hacer({ accion: 'nueva', estaca })} />
}

/** Cuántas fichas: barra, atajos y botón */
function ElegirCantidad({
  min,
  max,
  banca,
  ciegaGrande,
  etiqueta,
  enviando,
  onElegir,
  practica = false,
}: {
  min: number
  max: number
  banca: number
  ciegaGrande: number
  etiqueta: string
  enviando: boolean
  onElegir: (n: number) => void
  practica?: boolean
}) {
  const tope = Math.min(max, banca)
  const [n, setN] = useState(() => Math.max(min, Math.min(tope, ciegaGrande * 100)))
  useEffect(() => setN((x) => Math.max(min, Math.min(tope, x))), [min, tope])
  const [pidiendo, setPidiendo] = useState(false)
  // El rescate desde la misma mesa (la sala se entera sola y esta pantalla se actualiza con la banca nueva)
  const rescate = async () => {
    setPidiendo(true)
    try {
      const r = await fetch('/api/juegos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'rescate' }) })
      const d = (await r.json().catch(() => null)) as { error?: string } | null
      if (r.ok) toast.success(`+${miles(RESCATE)} fichas en tu banca`)
      else toast.error(d?.error ?? 'No se ha podido pedir el rescate.')
    } catch {
      toast.error('Sin conexión: prueba otra vez.')
    } finally {
      setPidiendo(false)
    }
  }
  if (tope < min)
    return (
      <div className="flex max-w-sm flex-col items-center gap-2 rounded-xl bg-black/25 px-4 py-3 text-sm text-white/80">
        <span>
          No te llega: en esta mesa hace falta al menos <b className="text-white">{miles(min)}</b> y tienes <b className="text-white">{miles(banca)}</b> en la banca.
        </span>
        {practica ? (
          <span className="text-xs text-white/65">Son fichas de práctica: empieza otra sesión con un montón más grande.</span>
        ) : banca >= UMBRAL_DE_RESCATE ? (
          <span className="text-xs text-white/65">Elige unas ciegas más bajas para sentarte con lo que tienes.</span>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={pidiendo}
              onClick={() => void rescate()}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--ls-acc)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <LifeBuoy className="h-3.5 w-3.5" /> Pedir el rescate: +{miles(RESCATE)}
            </button>
            <Link href="/dashboard/juegos" className="flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-black hover:bg-white">
              Ir a la sala
            </Link>
          </div>
        )}
      </div>
    )
  // Los montones de siempre: corto, normal, grande y todo lo que se puede
  const montones = [
    { t: 'Corto', v: ciegaGrande * 40 },
    { t: 'Normal', v: ciegaGrande * 100 },
    { t: 'Grande', v: ciegaGrande * 200 },
    { t: 'Todo', v: tope },
  ]
    .map((x) => ({ ...x, v: Math.max(min, Math.min(tope, x.v)) }))
    .filter((x, i, xs) => xs.findIndex((y) => y.v === x.v) === i)
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl bg-black/25 p-4">
      <div className="flex items-center gap-2 text-2xl font-bold tabular-nums text-white">
        <Ficha tam={22} /> <NumeroAnimado valor={n} />
      </div>
      <div className="grid w-full gap-1.5" style={{ gridTemplateColumns: `repeat(${montones.length}, minmax(0, 1fr))` }}>
        {montones.map((a) => (
          <button
            key={a.t}
            type="button"
            onClick={() => setN(a.v)}
            className={`flex flex-col items-center justify-end gap-1 rounded-xl px-1 pb-1.5 pt-2 transition ${n === a.v ? 'bg-white text-black shadow-lg' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            <div className="flex h-[40px] items-end">
              <MontonDeFichas n={a.v} tam={13} />
            </div>
            <span className="text-[11px] font-semibold">{a.t}</span>
            <span className={`text-[10px] tabular-nums ${n === a.v ? 'text-black/60' : 'text-white/60'}`}>{miles(a.v)}</span>
          </button>
        ))}
      </div>
      {tope > min && (
        <input type="range" min={min} max={tope} step={ciegaGrande} value={n} onChange={(ev) => setN(Number(ev.target.value))} className="w-full accent-[#F26212]" aria-label="Cuántas fichas" />
      )}
      <div className="text-[11px] text-white/55">Te quedarán {miles(banca - n)} en la banca</div>
      <motion.button
        whileTap={{ scale: 0.96 }}
        type="button"
        disabled={enviando}
        onClick={() => onElegir(n)}
        className="w-full rounded-xl bg-[var(--ls-acc)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-90 disabled:opacity-50"
      >
        {etiqueta} {miles(n)}
      </motion.button>
    </div>
  )
}

function Recomprar({ p, banca, enviando, hacer, practica }: { p: VistaPoker; banca: number; enviando: boolean; hacer: (c: Record<string, unknown>) => Promise<boolean>; practica: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-2 text-center">
      <div className="text-sm font-medium text-white">Te has quedado sin fichas en la mesa. ¿Recompras o te levantas?</div>
      <ElegirCantidad
        min={p.compraMin}
        max={p.compraMax}
        banca={banca}
        ciegaGrande={p.ciegas[1]}
        etiqueta="Recomprar"
        enviando={enviando}
        practica={practica}
        onElegir={(cantidad) => void hacer({ accion: 'recomprar', cantidad })}
      />
    </div>
  )
}

function Esperando({ p, nombres }: { p: VistaPoker; nombres: readonly string[] }) {
  const ap = useApaisado()
  const faltan = p.otros.filter((j) => !p.sentado[j] && !p.fuera[j])
  const lista = faltan.length <= 1 ? (nombres[faltan[0]] ?? '') : `${faltan.slice(0, -1).map((j) => nombres[j]).join(', ')} y ${nombres[faltan[faltan.length - 1]]}`
  return (
    <div className={`flex ${ap.si ? 'h-full' : 'min-h-[380px]'} flex-col items-center justify-center gap-4 text-center`}>
      <div className="flex -space-x-3">
        {[0, 1].map((i) => (
          <motion.div key={i} animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.25 }}>
            <NaipeFrances bocaAbajo ancho={58} />
          </motion.div>
        ))}
      </div>
      <div className="text-base font-semibold text-white">
        Estás sentado con <span className="tabular-nums">{miles(p.fichas[p.yo])}</span> fichas
      </div>
      <div className="max-w-sm text-sm text-white/70">
        {faltan.length === 1
          ? `Esperando a que ${lista} se siente. Le ha llegado el aviso; en cuanto se siente se reparte.`
          : `Esperando a que se sienten ${lista}. Les ha llegado el aviso; en cuanto estéis todos se reparte.`}
      </div>
    </div>
  )
}

function Tapete({
  p,
  nombres,
  enviando,
  hacer,
  ancho,
  banca,
}: {
  p: VistaPoker
  nombres: readonly string[]
  enviando: boolean
  hacer: (c: Record<string, unknown>) => Promise<boolean>
  ancho: number
  /** Solo en el móvil tumbado, que no tiene la columna de al lado */
  banca?: readonly number[]
}) {
  const ap = useApaisado()
  const manoViva = useManoViva()
  const q = (n: number) => Math.round(n * Math.min(1.2, ap.alto / 378))
  const yo = p.yo
  const aDos = p.n === 2
  // A dos, «el otro» de siempre; a más, la fila de asientos
  const el: Asiento = aDos ? p.otros[0] : -1
  const suNombre = aDos ? (nombres[el] ?? '') : ''
  const nombre = (j: Asiento) => (j === yo ? 'tú' : (nombres[j] ?? ''))
  const enJuego = p.fase === 'preflop' || p.fase === 'flop' || p.fase === 'turn' || p.fase === 'river'
  const op = p.opciones
  const meToca = op !== null
  const [cuanto, setCuanto] = useState(op?.subirMin ?? 0)
  useEffect(() => {
    if (op) setCuanto(op.subirMin)
  }, [op?.subirMin, op?.subirMax, p.mano, p.fase]) // eslint-disable-line react-hooks/exhaustive-deps

  // Las cartas a la medida de la pantalla
  const comun = ap.si ? q(54) : Math.max(44, Math.min(74, Math.floor((ancho - 4 * 8) / 5)))
  const mia = ap.si ? q(60) : Math.max(58, Math.min(88, Math.floor(ancho * 0.22)))
  const suya = ap.si ? q(42) : Math.max(44, Math.min(64, Math.floor(ancho * 0.15)))
  // Las de los asientos a más de dos, pequeñas
  const mini = ap.si ? q(p.n > 4 ? 24 : 28) : Math.max(28, Math.min(44, Math.floor(ancho / (p.n * 2.6))))

  const r = p.resultado
  const ganadoras = useMemo(() => {
    if (!r?.mejores || r.ganador === null) return new Set<string>()
    return new Set((r.mejores[r.ganador] ?? []).map(idCartaF))
  }, [r])
  const luzDe = (c: CartaF) => (ganadoras.has(idCartaF(c)) ? 'rgba(250,204,21,.85)' : undefined)
  const bote = p.bote + p.apuestas.reduce((t, x) => t + x, 0)
  const meRetire = Boolean(r?.retirada && r.ganador !== yo && p.misCartas.length)

  const cobran = r?.ganadores && r.cobros ? r.ganadores.filter((g) => (r.cobros?.[g] ?? 0) > 0) : []
  const textoResultado = !r
    ? null
    : aDos
      ? r.ganador === null
        ? `Bote repartido (${miles(r.bote)})`
        : `${r.ganador === yo ? 'Te llevas' : `${suNombre} se lleva`} ${miles(r.bote)}${r.retirada ? ` · ${r.ganador === yo ? `${suNombre} se retira` : 'te has retirado'}` : ''}`
      : r.ganador !== null
        ? `${r.ganador === yo ? 'Te llevas' : `${nombres[r.ganador]} se lleva`} ${miles(r.bote)}${r.retirada ? (r.ganador === yo ? ' · los demás se retiran' : meRetire ? ' · te has retirado' : ' · los demás se retiran') : ''}`
        : `Se reparte el bote: ${cobran.map((g) => `${g === yo ? 'tú' : nombres[g]} ${miles(r.cobros?.[g] ?? 0)}`).join(' · ')}`

  const estado = r
    ? textoResultado
    : meToca
      ? op.pasar
        ? p.fase === 'preflop'
          ? 'Te toca: pasa o sube'
          : 'Te toca: pasa o apuesta'
        : `Te toca: ${miles(op.igualar)} para igualar`
      : p.turno !== null && enJuego
        ? `Le toca a ${nombre(p.turno)}`
        : ''

  const medio = Math.floor(bote / 2)
  const atajos = op?.puedeSubir
    ? [
        { t: 'Mín.', v: op.subirMin },
        { t: '½ bote', v: Math.max(op.subirMin, Math.min(op.subirMax, op.apuestaRival + medio)) },
        { t: 'Bote', v: Math.max(op.subirMin, Math.min(op.subirMax, op.apuestaRival + bote + op.igualar)) },
      ]
    : []

  const susCartas = (
    <div className="flex gap-1.5 sm:gap-2" style={{ perspective: 600 }}>
      {(p.susCartas ?? [null, null]).map((c, i) => (
        <motion.div
          key={`${p.mano}-${c ? idCartaF(c) : `dorso-${i}`}`}
          initial={c ? { rotateY: 180 } : { y: 90, opacity: 0, rotate: -12 }}
          animate={{ rotateY: 0, y: 0, opacity: 1, rotate: 0 }}
          transition={c ? { duration: 0.5, delay: i * 0.12 } : { type: 'spring', stiffness: 220, damping: 18, delay: 0.1 + i * 0.12 }}
        >
          <NaipeFrances carta={c ?? undefined} bocaAbajo={!c} ancho={suya} luz={c ? luzDe(c) : undefined} apagada={Boolean(r?.retirada && r.ganador === yo)} de="suyo" />
        </motion.div>
      ))}
    </div>
  )
  const comunes = (
    <div className="flex gap-2" style={{ perspective: 800 }}>
      {Array.from({ length: 5 }, (_, i) => {
        const c = p.comunes[i]
        return c ? (
          <motion.div
            key={`${p.mano}-${idCartaF(c)}`}
            initial={{ opacity: 0, y: -24, rotateY: 180 }}
            animate={{ opacity: 1, y: 0, rotateY: 0 }}
            transition={{ duration: 0.45, delay: (i < 3 ? i : 0) * 0.12 }}
          >
            <NaipeFrances carta={c} ancho={comun} luz={luzDe(c)} />
          </motion.div>
        ) : (
          <div key={`hueco-${i}`} className="rounded-[7px] border border-dashed border-white/15" style={{ width: comun, height: Math.round(comun * 1.4) }} />
        )
      })}
    </div>
  )
  const estadoJSX = (
    <motion.div
      key={estado ?? ''}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative z-20 min-h-[24px] text-center text-sm font-medium ${r?.ganador === yo ? 'text-amber-200' : 'text-white'}`}
      aria-live="polite"
    >
      {estado}
    </motion.div>
  )
  const jugadasJSX = r && !r.retirada && r.jugadas && (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-white/75">
      {[yo, ...p.otros]
        .filter((j) => r.jugadas?.[j])
        .map((j) => (
          <span key={j} className={cobran.includes(j) || r.ganador === j ? 'text-amber-100' : ''}>
            {j === yo ? 'Tú' : nombres[j]}: <b className="text-white">{r.jugadas?.[j]}</b>
          </span>
        ))}
    </div>
  )
  // A más de dos: un asiento por cada uno de los demás, en el orden en que juegan después de ti
  const asiento = (j: Asiento) => {
    const toca = p.turno === j && enJuego
    const dentro = p.enMano[j]
    const vistas = p.cartas[j]
    const se = p.fuera[j] ? 'se ha ido' : !p.sentado[j] ? 'sin sentar' : p.fichas[j] === 0 && !dentro ? 'sin fichas' : `${miles(p.fichas[j])}`
    const retirado = (enJuego || p.fase === 'fin') && p.sentado[j] && !dentro && p.fichas[j] + p.apuestas[j] > 0
    const gana = Boolean(r && (r.ganador === j || cobran.includes(j)))
    return (
      <div
        key={j}
        className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-2 py-1.5 transition-colors ${
          toca ? 'border-amber-300/70 bg-amber-300/10' : gana ? 'border-amber-200/50 bg-amber-200/5' : !p.sentado[j] || retirado ? 'border-white/5 bg-black/20 opacity-55' : 'border-white/10 bg-black/20'
        }`}
      >
        <div className="flex items-center gap-1.5">
          {p.boton === j && <BotonD pequeno />}
          <div className="flex gap-1" style={{ height: Math.round(mini * 1.4), perspective: 600 }}>
            {vistas
              ? vistas.map((c, i) => (
                  <motion.div key={`${p.mano}-${idCartaF(c)}`} initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.5, delay: i * 0.12 }}>
                    <NaipeFrances carta={c} ancho={mini} luz={luzDe(c)} de={j} />
                  </motion.div>
                ))
              : dentro
                ? [0, 1].map((i) => (
                    <motion.div key={`${p.mano}-dorso-${i}`} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 18, delay: 0.1 + i * 0.1 }}>
                      <NaipeFrances bocaAbajo ancho={mini} de={j} />
                    </motion.div>
                  ))
                : null}
          </div>
        </div>
        <EtiquetaJugador compacta sitio={j} nombre={nombres[j] ?? ''} extra={se} leToca={toca} />
        <div className="flex min-h-[22px] items-center gap-1">
          {retirado && !r ? <span className="text-[10px] uppercase tracking-wide text-white/45">Se ha retirado</span> : <Fichas n={p.apuestas[j]} de={j} />}
        </div>
      </div>
    )
  }
  const filaDeAsientos = <div className="flex max-w-full flex-wrap items-start justify-center gap-1.5 sm:gap-2">{p.otros.map(asiento)}</div>
  // Tus dos cartas: se levantan al pasar el ratón o el dedo (como las manos de los demás juegos)
  const misCartas = (
    <div {...manoViva.contenedor} className="flex gap-1.5 sm:gap-2" style={manoViva.contenedor.style}>
      {p.misCartas.map((c, i) => (
        <motion.div
          key={`${p.mano}-${idCartaF(c)}`}
          data-mano={i}
          initial={{ opacity: 0, y: -120, rotate: 14, scale: 0.7 }}
          animate={{ opacity: 1, y: meToca ? -4 : 0, rotate: (i - 0.5) * 4, scale: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 18, delay: i * 0.12 }}
          style={{ zIndex: manoViva.sobre === i ? 10 : undefined }}
        >
          <div style={manoViva.levantar(i, Math.round(mia * 1.4), true)}>
            <NaipeFrances carta={c} ancho={mia} luz={luzDe(c)} apagada={meRetire || (enJuego && !p.enMano[yo])} />
          </div>
        </motion.div>
      ))}
    </div>
  )

  // EN EL MÓVIL TUMBADO: la mesa a la izquierda (el otro arriba, las comunes en medio, tú abajo) y a la derecha cómo vais y los botones
  if (ap.si) {
    const neto = p.neto[yo]
    return (
      <div className="flex h-full w-full gap-3">
        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          {aDos ? (
            <div className="flex items-center justify-center gap-3">
              <EtiquetaJugador nombre={suNombre} extra={`${miles(p.fichas[el])} fichas`} leToca={p.turno === el} />
              {p.boton === el && <BotonD />}
              {susCartas}
              <MontonDeFichas n={p.fichas[el]} tam={q(13)} max={3} />
              <Fichas n={p.apuestas[el]} de="suyo" />
            </div>
          ) : (
            filaDeAsientos
          )}
          <div className="flex flex-col items-center gap-1.5">
            {comunes}
            <div className="flex items-center gap-3 text-sm text-white/80">
              <span>Bote</span>
              {!r && <MontonDeFichas n={bote} tam={q(13)} max={2} />}
              <Fichas n={r ? r.bote : bote} grande hacia={r && r.ganador !== null ? (r.ganador === yo ? 'abajo' : 'arriba') : null} />
            </div>
            {estadoJSX}
            {jugadasJSX}
          </div>
          <div className={`flex items-center justify-center gap-3 ${p.misCartas.length ? '' : 'opacity-60'}`}>
            <Fichas n={p.apuestas[yo]} />
            {p.boton === yo && <BotonD />}
            {misCartas}
            <MontonDeFichas n={p.fichas[yo]} tam={q(13)} max={3} />
            <div className="flex flex-col items-start gap-1">
              <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${miles(p.fichas[yo])} fichas`} leToca={meToca} soyYo />
              {p.miJugada && <span className="rounded-md bg-black/25 px-2 py-0.5 text-xs text-amber-100">Llevas: {p.miJugada}</span>}
            </div>
          </div>
        </div>

        <div className="flex w-[190px] shrink-0 flex-col justify-between gap-2 py-0.5">
          <div className="space-y-0.5 rounded-xl bg-black/25 px-3 py-2 text-[11px] tabular-nums text-white/75">
            <div className="flex justify-between gap-2">
              <span className="text-white">Mano {p.mano}</span>
              <span>
                Ciegas {p.ciegas[0]}/{p.ciegas[1]}
              </span>
            </div>
            {banca && (
              <div className="flex justify-between gap-2">
                <span className="flex items-center gap-1">
                  <Coins className="h-3 w-3 text-amber-300" /> Banca
                </span>
                <NumeroAnimado valor={banca[yo]} className="text-white" />
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span>Vas</span>
              <span className={neto > 0 ? 'font-semibold text-emerald-300' : neto < 0 ? 'text-red-300' : ''}>
                {neto > 0 ? '+' : ''}
                {miles(neto)}
              </span>
            </div>
          </div>
          <AnimatePresence>
            {op && (
              <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} className="flex flex-col gap-2">
                {op.puedeSubir && (
                  <div className="flex flex-col gap-1.5 rounded-xl bg-black/25 p-2">
                    {op.subirMax > op.subirMin && (
                      <>
                        <input
                          type="range"
                          min={op.subirMin}
                          max={op.subirMax}
                          step={1}
                          value={cuanto}
                          onChange={(ev) => setCuanto(Number(ev.target.value))}
                          className="w-full accent-[#F26212]"
                          aria-label="Cuánto subir"
                        />
                        <div className="flex justify-between gap-1">
                          {atajos.map((a) => (
                            <button key={a.t} type="button" onClick={() => setCuanto(a.v)} className="flex-1 rounded-md bg-white/10 py-1 text-[11px] text-white/80 active:bg-white/20">
                              {a.t}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <BotonDeJugada disabled={enviando} tono="naranja" onClick={() => void hacer(cuanto >= op.subirMax ? { accion: 'todo' } : { accion: 'subir', hasta: cuanto })}>
                      {cuanto >= op.subirMax ? `Con todo (${miles(op.subirMax)})` : `${op.apuestaRival === 0 ? 'Apostar' : 'Subir a'} ${miles(cuanto)}`}
                    </BotonDeJugada>
                  </div>
                )}
                <BotonDeJugada disabled={enviando} onClick={() => void hacer({ accion: op.pasar ? 'pasar' : 'igualar' })}>
                  {op.pasar ? 'Pasar' : `Igualar ${miles(op.igualar)}`}
                </BotonDeJugada>
                {!op.pasar && (
                  <BotonDeJugada disabled={enviando} onClick={() => void hacer({ accion: 'retirarse' })} tono="rojo">
                    Retirarse
                  </BotonDeJugada>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-[520px] flex-col justify-between gap-3 sm:min-h-[560px]">
      {/* El otro (a más de dos, los demás) */}
      {aDos ? (
        <div className="flex flex-col items-center gap-2">
          <EtiquetaJugador nombre={suNombre} extra={`${miles(p.fichas[el])} fichas`} leToca={p.turno === el} />
          <div className="flex items-center gap-3">
            {p.boton === el && <BotonD />}
            {susCartas}
            <MontonDeFichas n={p.fichas[el]} tam={18} />
          </div>
          <Fichas n={p.apuestas[el]} de="suyo" />
        </div>
      ) : (
        filaDeAsientos
      )}

      {/* La mesa: las comunes y el bote */}
      <div className="flex flex-col items-center gap-2.5 sm:gap-3">
        {comunes}
        <div className="flex items-center gap-3 text-sm text-white/80">
          <span>Bote</span>
          {!r && <MontonDeFichas n={bote} tam={18} max={3} />}
          <Fichas n={r ? r.bote : bote} grande hacia={r && r.ganador !== null ? (r.ganador === yo ? 'abajo' : 'arriba') : null} />
        </div>
        {estadoJSX}
        {jugadasJSX}
      </div>

      {/* Tú */}
      <div className={`flex flex-col items-center gap-2 ${p.misCartas.length || !enJuego ? '' : 'opacity-60'}`}>
        <Fichas n={p.apuestas[yo]} />
        <div className="flex items-center gap-3">
          {p.boton === yo && <BotonD />}
          {misCartas}
          <MontonDeFichas n={p.fichas[yo]} tam={18} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${miles(p.fichas[yo])} fichas`} leToca={meToca} soyYo />
          {p.miJugada && <span className="rounded-md bg-black/25 px-2 py-0.5 text-xs text-amber-100">Llevas: {p.miJugada}</span>}
        </div>

        {/* Lo que puedo hacer */}
        <div className="mt-1 flex min-h-[44px] w-full flex-wrap items-center justify-center gap-2">
          <AnimatePresence>
            {op && (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="flex w-full flex-wrap items-center justify-center gap-2">
                {!op.pasar && (
                  <BotonDeJugada disabled={enviando} onClick={() => void hacer({ accion: 'retirarse' })} tono="rojo">
                    Retirarse
                  </BotonDeJugada>
                )}
                <BotonDeJugada disabled={enviando} onClick={() => void hacer({ accion: op.pasar ? 'pasar' : 'igualar' })}>
                  {op.pasar ? 'Pasar' : `Igualar ${miles(op.igualar)}`}
                </BotonDeJugada>
                {op.puedeSubir && (
                  <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-black/25 px-2 py-1.5 sm:w-auto">
                    {op.subirMax > op.subirMin && (
                      <>
                        <input
                          type="range"
                          min={op.subirMin}
                          max={op.subirMax}
                          step={1}
                          value={cuanto}
                          onChange={(ev) => setCuanto(Number(ev.target.value))}
                          className="w-full min-w-[120px] flex-1 accent-[#F26212] sm:w-36 sm:flex-none"
                          aria-label="Cuánto subir"
                        />
                        <div className="flex gap-1">
                          {atajos.map((a) => (
                            <button key={a.t} type="button" onClick={() => setCuanto(a.v)} className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] text-white/80 hover:bg-white/20">
                              {a.t}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <BotonDeJugada disabled={enviando} tono="naranja" onClick={() => void hacer(cuanto >= op.subirMax ? { accion: 'todo' } : { accion: 'subir', hasta: cuanto })}>
                      {cuanto >= op.subirMax ? `Con todo (${miles(op.subirMax)})` : `${op.apuestaRival === 0 ? 'Apostar' : 'Subir a'} ${miles(cuanto)}`}
                    </BotonDeJugada>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

/** Al lado (debajo en el móvil): la banca, cómo vais, la gráfica y lo que ha pasado en la mano */
function Lateral({ p, nombres, banca }: { p: VistaPoker; nombres: readonly string[]; banca: readonly number[] }) {
  const yo = p.yo
  return (
    <div className="grid grid-cols-2 gap-2 text-xs text-white/75 lg:flex lg:flex-col lg:gap-3">
      <div className="rounded-xl bg-black/20 p-3">
        <div className="flex items-center gap-1.5 text-white">
          <Coins className="h-3.5 w-3.5 text-amber-300" /> Banca
        </div>
        <div className="mt-1.5 space-y-0.5 tabular-nums">
          <div className="flex justify-between gap-2">
            <span>Tú</span>
            <NumeroAnimado valor={banca[yo] ?? 0} className="font-semibold text-white" />
          </div>
          {p.otros.map((j) => (
            <div key={j} className="flex justify-between gap-2">
              <span className="truncate">{nombres[j]}</span>
              <NumeroAnimado valor={banca[j] ?? 0} />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-xl bg-black/20 p-3">
        <div className="text-white">
          Mano <b className="tabular-nums">{p.mano}</b> · {p.ciegas[0]}/{p.ciegas[1]}
        </div>
        <div className="mt-1.5 space-y-0.5 tabular-nums">
          {[yo, ...p.otros].map((j) => (
            <div key={j} className="flex justify-between gap-2">
              <span className="truncate">{j === yo ? 'Tú vas' : `${nombres[j]} va`}</span>
              <span className={p.neto[j] > 0 ? 'font-semibold text-emerald-300' : p.neto[j] < 0 ? 'text-red-300' : ''}>
                {p.neto[j] > 0 ? '+' : ''}
                {miles(p.neto[j])}
              </span>
            </div>
          ))}
        </div>
        {p.evolucion.length > 1 && <Grafica puntos={p.evolucion.map((x) => x[yo])} />}
      </div>
      <div className="col-span-2 rounded-xl bg-black/20 p-3">
        <div className="mb-1.5 text-white">En esta mano</div>
        <ul className="max-h-[220px] space-y-1 overflow-y-auto">
          {p.registro.map((a, i) => (
            <motion.li key={`${p.mano}-${i}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className={a.j === null ? 'text-white/45' : ''}>
              {a.j === null ? a.t : `${a.j === yo ? 'Tú' : nombres[a.j]}: ${a.t}`}
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Cómo vas mano a mano */
function Grafica({ puntos }: { puntos: number[] }) {
  const w = 180
  const h = 44
  const serie = [0, ...puntos]
  const min = Math.min(0, ...serie)
  const max = Math.max(0, ...serie)
  const rango = max - min || 1
  const x = (i: number) => (i / (serie.length - 1)) * w
  const y = (v: number) => h - ((v - min) / rango) * h
  const linea = serie.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const ultimo = serie[serie.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-11 w-full" preserveAspectRatio="none" aria-label="Cómo vas en la sesión">
      <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,.2)" strokeDasharray="3 3" />
      <motion.path
        d={linea}
        fill="none"
        stroke={ultimo >= 0 ? '#6EE7B7' : '#FCA5A5'}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.8 }}
      />
    </svg>
  )
}

function FinalDeSesion({ p, nombres }: { p: VistaPoker; nombres: readonly string[] }) {
  const yo = p.yo
  return (
    <div className={`grid w-full gap-2 text-sm ${p.n > 2 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
      {[yo, ...p.otros].map((j) => (
        <div key={j} className="rounded-xl bg-white/5 px-3 py-2">
          <div className="text-xs text-white/60">{j === yo ? 'Tú' : nombres[j]}</div>
          <div className={`text-lg font-semibold tabular-nums ${p.neto[j] > 0 ? 'text-emerald-300' : p.neto[j] < 0 ? 'text-red-300' : 'text-white'}`}>
            {p.neto[j] > 0 ? '+' : ''}
            {miles(p.neto[j])}
          </div>
        </div>
      ))}
      <div className="col-span-full text-xs text-white/55">{p.boteMayor > 0 ? `Bote más gordo: ${miles(p.boteMayor)} · ` : ''}Las fichas han vuelto a la banca</div>
    </div>
  )
}

function BotonD({ pequeno }: { pequeno?: boolean }) {
  return (
    <motion.span
      layout
      className={`grid shrink-0 place-items-center rounded-full border-2 border-black/30 bg-white font-black text-black shadow ${pequeno ? 'h-5 w-5 text-[10px]' : 'h-6 w-6 text-[11px]'}`}
      title="El botón"
    >
      D
    </motion.span>
  )
}

function BotonDeJugada({ children, onClick, disabled, tono }: { children: ReactNode; onClick: () => void; disabled?: boolean; tono?: 'rojo' | 'naranja' }) {
  const color = tono === 'rojo' ? 'bg-red-500/85 hover:bg-red-500' : tono === 'naranja' ? 'bg-[var(--ls-acc)] hover:opacity-90' : 'bg-white/90 text-black hover:bg-white'
  return (
    <motion.button
      whileTap={{ scale: 0.94 }}
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl px-4 py-2 text-sm font-semibold shadow disabled:opacity-50 ${tono ? 'text-white' : ''} ${color}`}
    >
      {children}
    </motion.button>
  )
}

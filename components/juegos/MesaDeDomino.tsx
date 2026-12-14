'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { siguienteDe } from '@/lib/juegos/comun'
import { idFicha, type Ficha, type Lado, type VistaDomino } from '@/lib/juegos/domino'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { useApaisado } from './pantalla'
import { useManoViva } from './mano'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'
import { lisoDelReverso, useReverso, type DeQuien } from './aspecto'

/** LA MESA DEL DOMINÓ (a dos, a robar, la partida a 50). Las reglas en lib/juegos/domino.ts */
export function MesaDeDomino() {
  const mesa = useMesa<VistaDomino>('domino')
  return (
    <MarcoDeJuego
      juego="domino"
      mesa={mesa}
      reglas={<ReglasDelDomino />}
      portada={
        <div className="flex items-center gap-3">
          {(
            [
              [6, 6],
              [5, 3],
              [2, 4],
            ] as Ficha[]
          ).map((f, i) => (
            <div key={i} style={{ transform: `rotate(${(i - 1) * 10}deg)` }}>
              <FichaDeDomino a={f[0]} b={f[1]} unidad={44} vertical={i !== 1} />
            </div>
          ))}
        </div>
      }
      finalExtra={(p) => (
        <div className="text-sm tabular-nums text-white/75">
          {[p.yo, ...p.otros.map((o) => o.a)].map((a, k) => (
            <span key={a}>
              {k > 0 && ' · '}
              {mesa.e?.nombres[a]} {p.puntos[a]}
            </span>
          ))}{' '}
          en {p.numero} {p.numero === 1 ? 'mano' : 'manos'}
        </div>
      )}
    >
      {(p) => <Tapete p={p} nombres={mesa.e?.nombres ?? []} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function ReglasDelDomino() {
  return (
    <>
      <p>
        <b>Dominó a robar, de 2 a 4 y cada uno para sí.</b> 28 fichas, del blanco doble al seis doble. Siete para cada uno y el resto al pozo (a dos, catorce; a tres, siete; a cuatro, no
        queda pozo). Sale el que es mano (va rotando) con la que quiera; después hay que poner una ficha que case con uno de los dos extremos. Si no tienes, <b>robas</b> del pozo hasta que puedas;
        sin pozo, <b>pasas</b>.
      </p>
      <p>
        Gana la mano quien se queda sin fichas y se apunta los puntos que les quedan a los demás. Si nadie puede poner (<b>cierre</b>), gana quien suma menos y se apunta los de los demás. La
        partida, a 50 puntos. Si alguien lo deja a mitad, se queda fuera y los demás siguen.
      </p>
    </>
  )
}

const PUNTOS: Record<number, [number, number][]> = {
  0: [],
  1: [[50, 50]],
  2: [
    [27, 27],
    [73, 73],
  ],
  3: [
    [27, 27],
    [50, 50],
    [73, 73],
  ],
  4: [
    [27, 27],
    [73, 27],
    [27, 73],
    [73, 73],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [27, 24],
    [73, 24],
    [27, 50],
    [73, 50],
    [27, 76],
    [73, 76],
  ],
}

/** Una ficha dibujada: `unidad` es el lado de cada mitad */
export function FichaDeDomino({
  a,
  b,
  unidad,
  vertical,
  luz,
  apagada,
  bocaAbajo,
  de,
}: {
  a: number
  b: number
  unidad: number
  vertical?: boolean
  luz?: string
  apagada?: boolean
  bocaAbajo?: boolean
  de?: DeQuien
}) {
  const dorso = lisoDelReverso(useReverso(de))
  const ancho = vertical ? unidad : unidad * 2
  const alto = vertical ? unidad * 2 : unidad
  const mitad = (n: number, x: number, y: number) => PUNTOS[n].map(([px, py], i) => <circle key={i} cx={x + (vertical ? px : py)} cy={y + (vertical ? py : px)} r={9.5} fill="#1B1E24" />)
  return (
    <svg
      width={ancho}
      height={alto}
      viewBox={vertical ? '0 0 100 200' : '0 0 200 100'}
      // Sombra con box-shadow y esquinas redondeadas (no `filter`: con muchas fichas moviéndose, en el móvil, los filtros pesan)
      style={{
        display: 'block',
        borderRadius: Math.round(unidad * 0.15),
        boxShadow: `0 ${unidad > 24 ? 4 : 2}px ${unidad > 24 ? 6 : 3}px rgba(0,0,0,.4)${luz ? `, 0 0 6px 1px ${luz}` : ''}`,
        opacity: apagada ? 0.5 : 1,
      }}
      aria-label={bocaAbajo ? 'Ficha' : `${a}-${b}`}
    >
      <defs>
        <linearGradient id="marfil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFDF7" />
          <stop offset="1" stopColor="#EDE5D3" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width={vertical ? 96 : 196}
        height={vertical ? 196 : 96}
        rx="14"
        fill={bocaAbajo ? dorso.fondo : 'url(#marfil)'}
        stroke={luz ?? (bocaAbajo ? dorso.filete : 'rgba(0,0,0,.25)')}
        strokeWidth={luz ? 5 : 3}
      />
      {bocaAbajo ? (
        <rect
          x={vertical ? 35 : 85}
          y={vertical ? 85 : 35}
          width="30"
          height="30"
          transform={`rotate(45 ${vertical ? 50 : 100} ${vertical ? 100 : 50})`}
          fill="none"
          stroke={dorso.filete}
          strokeWidth="3"
        />
      ) : (
        <>
          {vertical ? <line x1="14" y1="100" x2="86" y2="100" stroke="rgba(0,0,0,.35)" strokeWidth="3" /> : <line x1="100" y1="14" x2="100" y2="86" stroke="rgba(0,0,0,.35)" strokeWidth="3" />}
          {vertical ? <circle cx="50" cy="100" r="5" fill="#B08D57" /> : <circle cx="100" cy="50" r="5" fill="#B08D57" />}
          {mitad(a, 0, 0)}
          {vertical ? mitad(b, 0, 100) : mitad(b, 100, 0)}
        </>
      )}
    </svg>
  )
}

/** Poner una ficha ya, sin esperar al servidor (que contesta lo mismo un momento después): sale de la mano y casa en la línea por su lado */
function preverDomino(f: Ficha, lado?: Lado) {
  return (v: VistaDomino): VistaDomino => {
    const id = idFicha(f)
    const resto = v.miMano.filter((x) => idFicha(x) !== id)
    if (resto.length === v.miMano.length) return v
    const linea = [...v.linea]
    const l: Lado = lado ?? ((v.jugables[id] ?? []).includes('der') ? 'der' : 'izq')
    if (!linea.length) linea.push({ a: f[0], b: f[1] })
    else if (l === 'izq') linea.unshift(f[1] === linea[0].a ? { a: f[0], b: f[1] } : { a: f[1], b: f[0] })
    else linea.push(f[0] === linea[linea.length - 1].b ? { a: f[0], b: f[1] } : { a: f[1], b: f[0] })
    return { ...v, miMano: resto, linea, jugables: {}, puedoRobar: false, puedoPasar: false, turno: resto.length ? siguienteDe(v.yo, v.n, 1, v.fuera) : null, ultima: { j: v.yo, que: 'pone', ficha: f, lado: l } }
  }
}

function Tapete({
  p,
  nombres,
  enviando,
  hacer,
}: {
  p: VistaDomino
  nombres: readonly string[]
  enviando: boolean
  hacer: (c: Record<string, unknown>, prever?: (v: VistaDomino) => VistaDomino) => Promise<boolean>
}) {
  const yo = p.yo
  // A dos, el otro; a más, una fila con cada uno
  const aDos = p.otros.length === 1
  const el = p.otros[0]?.a ?? (yo === 0 ? 1 : 0)
  const nombre = (j: number | null | undefined) => (j === null || j === undefined ? '' : (nombres[j] ?? ''))
  const suNombre = nombre(el)
  const meToca = p.turno === yo
  const [elegida, setElegida] = useState<string | null>(null)
  useEffect(() => setElegida(null), [p.linea.length, p.turno, p.numero])

  // La línea cabe siempre: las fichas se encogen según crece
  const ap = useApaisado()
  const caja = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(900)
  useEffect(() => {
    const el_ = caja.current
    if (!el_) return
    const ro = new ResizeObserver(() => setAncho(el_.clientWidth))
    ro.observe(el_)
    setAncho(el_.clientWidth)
    return () => ro.disconnect()
  }, [])
  const unidades = p.linea.reduce((s, x) => s + (x.a === x.b ? 1 : 2), 0) + 2.4
  // En el móvil la línea se parte en dos o tres filas en vez de hacerse diminuta
  const unidad = Math.max(18, Math.min(38, Math.floor((ancho - p.linea.length * 3 - 24) / Math.max(unidades, 1))))
  const unidadMano = ancho < 420 ? 32 : 40

  // Suena cada ficha que se pone
  const enLineaAntes = useRef<number | null>(null)
  useEffect(() => {
    const antes = enLineaAntes.current
    enLineaAntes.current = p.linea.length
    if (antes !== null && p.linea.length > antes) sonar('pieza')
  }, [p.linea.length])

  const mano = useManoViva()
  const poner = (id: string, lado?: Lado) => {
    const f = p.miMano.find((x) => idFicha(x) === id)
    void hacer({ accion: 'poner', ficha: id, lado }, f ? preverDomino(f, lado) : undefined)
  }
  const lados = elegida ? (p.jugables[elegida] ?? []) : []
  const ultimaIdx = p.ultima?.que === 'pone' ? (p.ultima.lado === 'izq' ? 0 : p.linea.length - 1) : -1
  const miMano = useMemo(() => [...p.miMano].sort((x, y) => x[0] + x[1] - (y[0] + y[1])), [p.miMano])
  const r = p.resultado

  const estado = r
    ? r.ganador === null
      ? aDos
        ? `Cierre con empate a ${r.sumas[0]}: nadie se apunta nada`
        : 'Cierre con empate: nadie se apunta nada'
      : `${
          r.como === 'domino'
            ? r.ganador === yo
              ? '¡Dominó!'
              : `Dominó de ${nombre(r.ganador)}.`
            : aDos
              ? `Cierre: gana ${r.ganador === yo ? 'tu mano' : suNombre} (${r.sumas[r.ganador]} contra ${r.sumas[el === r.ganador ? yo : el]}).`
              : `Cierre: gana ${r.ganador === yo ? 'tu mano' : nombre(r.ganador)}, que suma ${r.sumas[r.ganador]}.`
        } ${r.ganador === yo ? 'Te apuntas' : 'Se apunta'} ${r.puntos}`
    : meToca
      ? p.puedoRobar
        ? 'No tienes ficha que case: roba'
        : p.puedoPasar
          ? 'No tienes ficha y no queda pozo: pasa'
          : elegida && lados.length > 1
            ? 'Elige por qué lado ponerla'
            : p.linea.length
              ? 'Te toca poner'
              : 'Sales tú: pon la que quieras'
      : p.fuera[yo]
        ? 'Lo has dejado: miras cómo acaban'
        : p.ultima?.que === 'pasa' && p.ultima.j === yo
          ? `Has pasado. Le toca a ${nombre(p.turno)}`
          : `Le toca a ${nombre(p.turno)}${p.turno !== null && p.robadas[p.turno] ? ` (ha robado ${p.robadas[p.turno]})` : ''}`

  /** A más de dos: cada uno con sus fichas boca abajo (o boca arriba al acabar la mano) */
  const rivales = (u: number) => (
    <div className="flex max-w-full flex-wrap items-start justify-center gap-1.5 sm:gap-2">
      {p.otros.map((o) => {
        const toca = p.turno === o.a
        return (
          <div
            key={o.a}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-2 py-1.5 ${
              toca ? 'border-amber-300/70 bg-amber-300/10' : o.fuera ? 'border-white/5 bg-black/20 opacity-50' : 'border-white/10 bg-black/20'
            }`}
          >
            <div className="flex max-w-[180px] flex-wrap justify-center gap-0.5">
              {r && r.manos[o.a]?.length
                ? r.manos[o.a].map((f) => <FichaDeDomino key={idFicha(f)} a={f[0]} b={f[1]} unidad={u + 2} vertical />)
                : Array.from({ length: o.fichas }, (_, i) => <FichaDeDomino key={i} a={0} b={0} unidad={u} vertical bocaAbajo de={o.a} />)}
            </div>
            <EtiquetaJugador compacta sitio={o.a} nombre={nombre(o.a)} extra={o.fuera ? 'fuera' : `${o.fichas}${o.robadas ? ` (+${o.robadas})` : ''}`} leToca={toca} />
          </div>
        )
      })}
    </div>
  )

  const lineaDe = (unidad: number) => (
    <div className="flex flex-wrap items-center justify-center gap-[3px]">
      {lados.includes('izq') && <Hueco unidad={unidad} onClick={() => poner(elegida as string, 'izq')} />}
      <AnimatePresence initial={false}>
        {p.linea.map((x, i) => (
          <motion.div
            key={`${Math.min(x.a, x.b)}-${Math.max(x.a, x.b)}`}
            layout={ap.si ? false : 'position'}
            initial={{ opacity: 0, scale: 0.4, y: p.ultima?.j === p.yo ? 80 : -80, rotate: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <FichaDeDomino a={x.a} b={x.b} unidad={unidad} vertical={x.a === x.b} luz={i === ultimaIdx ? 'rgba(250,204,21,.9)' : undefined} />
          </motion.div>
        ))}
      </AnimatePresence>
      {lados.includes('der') && <Hueco unidad={unidad} onClick={() => poner(elegida as string, 'der')} />}
    </div>
  )
  // Pasar el dedo o el ratón por tus fichas las levanta; tocar una la pone (o la elige, si casa por los dos lados)
  const manoDe = (unidadMano: number) => (
    <div className="flex flex-wrap items-end justify-center" {...mano.contenedor} style={{ gap: Math.round(unidadMano * 0.18), ...mano.contenedor.style }}>
      <AnimatePresence initial={false}>
        {miMano.map((f, i) => {
          const id = idFicha(f)
          const vale = meToca && !enviando && Boolean(p.jugables[id])
          return (
            <motion.button
              key={id}
              type="button"
              data-mano={i}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: elegida === id ? -16 : 0 }}
              exit={{ opacity: 0, y: -70, transition: { duration: 0.16 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              aria-disabled={!vale}
              onClick={() => {
                if (!vale) return
                const ls = p.jugables[id] ?? []
                if (ls.length > 1 && p.linea.length) setElegida(elegida === id ? null : id)
                else poner(id, ls[0])
              }}
              title={vale ? `Poner el ${f[0]}-${f[1]}` : `${f[0]}-${f[1]}`}
              className={vale ? 'cursor-pointer' : 'cursor-default'}
            >
              <div style={mano.levantar(i, unidadMano * 2, vale)}>
                <FichaDeDomino a={f[0]} b={f[1]} unidad={unidadMano} vertical luz={elegida === id ? 'rgba(250,204,21,.9)' : undefined} apagada={meToca && !vale} />
              </div>
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
  const botones = (
    <>
      {p.puedoRobar && (
        <button
          type="button"
          disabled={enviando}
          onClick={() => void hacer({ accion: 'robar' })}
          className="rounded-lg bg-white/90 px-3 py-1 text-xs font-semibold text-black hover:bg-white disabled:opacity-50"
        >
          Robar
        </button>
      )}
      {p.puedoPasar && (
        <button
          type="button"
          disabled={enviando}
          onClick={() => void hacer({ accion: 'pasar' })}
          className="rounded-lg bg-white/90 px-3 py-1 text-xs font-semibold text-black hover:bg-white disabled:opacity-50"
        >
          Pasar
        </button>
      )}
    </>
  )

  // EN EL MÓVIL TUMBADO: arriba el marcador, el otro y el pozo; en medio la línea; abajo tus fichas con los botones al lado
  if (ap.si) {
    const q = (n: number) => Math.round(n * Math.min(1.2, ap.alto / 378))
    const unidadA = Math.max(15, Math.min(q(30), Math.floor((ancho - p.linea.length * 3 - 24) / Math.max(unidades, 1))))
    return (
      <div className="flex h-full w-full flex-col justify-between gap-2">
        <div className="flex items-start justify-between gap-3">
          <Marcador p={p} nombres={nombres} />
          {aDos ? (
            <div className="flex flex-col items-center gap-1.5">
              <EtiquetaJugador sitio={el} nombre={suNombre} extra={`${p.fichasDelOtro} ${p.fichasDelOtro === 1 ? 'ficha' : 'fichas'}`} leToca={p.turno === el} />
              <div className="flex flex-wrap justify-center gap-1">
                {r
                  ? r.manos[el].map((f) => <FichaDeDomino key={idFicha(f)} a={f[0]} b={f[1]} unidad={q(16)} vertical />)
                  : Array.from({ length: p.fichasDelOtro }, (_, i) => <FichaDeDomino key={i} a={0} b={0} unidad={q(14)} vertical bocaAbajo de="suyo" />)}
              </div>
            </div>
          ) : (
            <div className="min-w-0 flex-1">{rivales(q(9))}</div>
          )}
          <div className="flex min-w-[110px] flex-col items-end gap-1 text-xs text-white/75">
            <div className="relative mt-1.5 h-[40px] w-[36px]">
              {Array.from({ length: Math.min(4, Math.ceil(p.enPozo / 4)) }, (_, k) => (
                <div key={k} className="absolute" style={{ left: k * 2, top: -k * 2 + 4 }}>
                  <FichaDeDomino a={0} b={0} unidad={17} vertical bocaAbajo />
                </div>
              ))}
            </div>
            <span className="tabular-nums">{p.enPozo ? `${p.enPozo} en el pozo` : 'Sin pozo'}</span>
          </div>
        </div>
        <div ref={caja} className="flex min-h-0 flex-1 items-center justify-center">
          {p.linea.length === 0 ? <div className="rounded-xl border border-dashed border-white/20 px-6 py-6 text-sm text-white/55">La mesa está vacía</div> : lineaDe(unidadA)}
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="text-center text-sm font-medium text-white" aria-live="polite">
              {estado}
            </div>
            {manoDe(q(28))}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 pb-1">
            <div className="flex gap-2">{botones}</div>
            <EtiquetaJugador nombre={`${nombre(yo)} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'ficha' : 'fichas'}`} leToca={meToca} soyYo />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-[520px] flex-col justify-between gap-4 sm:min-h-[560px]">
      {/* El otro y el marcador */}
      <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap sm:gap-4">
        <Marcador p={p} nombres={nombres} />
        <div className="order-first flex w-full flex-col items-center gap-2 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
          {aDos ? (
            <>
              <EtiquetaJugador sitio={el} nombre={suNombre} extra={`${p.fichasDelOtro} ${p.fichasDelOtro === 1 ? 'ficha' : 'fichas'}`} leToca={p.turno === el} />
              <div className="flex flex-wrap justify-center gap-1.5">
                {r
                  ? r.manos[el].map((f) => <FichaDeDomino key={idFicha(f)} a={f[0]} b={f[1]} unidad={24} vertical />)
                  : Array.from({ length: p.fichasDelOtro }, (_, i) => <FichaDeDomino key={i} a={0} b={0} unidad={20} vertical bocaAbajo de="suyo" />)}
              </div>
            </>
          ) : (
            rivales(12)
          )}
        </div>
        <div className="flex min-w-[120px] flex-col items-end gap-1 text-xs text-white/75">
          <div className="relative h-[46px] w-[40px]">
            {Array.from({ length: Math.min(4, Math.ceil(p.enPozo / 4)) }, (_, k) => (
              <div key={k} className="absolute" style={{ left: k * 2, top: -k * 2 }}>
                <FichaDeDomino a={0} b={0} unidad={20} vertical bocaAbajo />
              </div>
            ))}
          </div>
          <span className="tabular-nums">{p.enPozo ? `${p.enPozo} en el pozo` : 'Sin pozo'}</span>
        </div>
      </div>

      {/* La línea */}
      <div ref={caja} className="flex min-h-[130px] items-center justify-center">
        {p.linea.length === 0 ? <div className="rounded-xl border border-dashed border-white/20 px-6 py-8 text-sm text-white/55">La mesa está vacía</div> : lineaDe(unidad)}
      </div>

      {/* Tú */}
      <div className="flex flex-col items-center gap-2">
        <div className="min-h-[22px] text-sm font-medium text-white" aria-live="polite">
          {estado}
        </div>
        <div className="flex min-h-[92px] items-end justify-center">{manoDe(unidadMano)}</div>
        <div className="flex min-h-[34px] flex-wrap items-center justify-center gap-3">
          <EtiquetaJugador nombre={`${nombre(yo)} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'ficha' : 'fichas'}`} leToca={meToca} soyYo />
          {botones}
        </div>
      </div>
    </div>
  )
}

function Hueco({ unidad, onClick }: { unidad: number; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0.55, 1, 0.55] }}
      transition={{ duration: 1.4, repeat: Infinity }}
      className="rounded-lg border-2 border-dashed border-amber-300 bg-amber-300/15 text-xs font-semibold text-amber-100"
      style={{ width: unidad * 2, height: unidad }}
      title="Ponerla aquí"
    >
      Aquí
    </motion.button>
  )
}

function Marcador({ p, nombres }: { p: VistaDomino; nombres: readonly string[] }) {
  const yo = p.yo
  const fila = (j: number, nombre: string) => (
    <div className="flex items-center gap-2">
      <span className="w-14 truncate text-white/80">{nombre}</span>
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-[var(--ls-acc)]" style={{ width: `${Math.min(100, (p.puntos[j] / p.meta) * 100)}%` }} />
      </div>
      <b className="w-6 text-right tabular-nums text-white">{p.puntos[j]}</b>
    </div>
  )
  return (
    <div className="min-w-[120px] rounded-xl bg-black/20 px-3 py-2 text-xs">
      <div className="mb-1 text-white/55">
        Mano {p.numero} · a {p.meta}
      </div>
      {fila(yo, 'Tú')}
      {p.otros.map((o) => (
        <div key={o.a} className={`mt-1 ${o.fuera ? 'opacity-40' : ''}`}>
          {fila(o.a, nombres[o.a] ?? '')}
        </div>
      ))}
    </div>
  )
}

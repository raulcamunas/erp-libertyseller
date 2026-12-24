'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cubicBezier, useReducedMotion } from 'framer-motion'
import { MAPAS, codigoCorto, lugarDelAlmacen, type MapaDeZona } from '@/lib/fba/almacenes/mapas'
import { diasDeStock, type AlmacenFba, type FlujoEntreAlmacenes, type FlujoEntrePaises, type FotoAlmacenes } from '@/lib/fba/almacenes/foto'
import { entero } from '../formato'
import { cx } from '../comun/ui'

/**
 * EL MAPA DE «ALMACENES» EN 3D (22 dic 2026).
 *
 *   · Europa sobre un tablero (plano desde el 24 dic 2026: la perspectiva CSS con rotateX hacía que Chrome pintase el mapa como imagen
 *     y la estirase, y textos y bordes salían borrosos; el relieve lo dan las paredes y las sombras); cada país con stock se levanta (más alto cuanto más tiene) con sus paredes y su sombra, y lleva
 *     encima un cartel con la cifra.
 *   · Pulsar un país lo levanta un poco más y la cámara se acerca a él (se anima el viewBox): dentro, cada almacén de Amazon es una nave
 *     en 3D (más larga cuanto más stock; franja naranja = tiene stock en traslado) donde está su ciudad (MAD → Madrid, TRN → Turín; ver
 *     CIUDADES_FC), y los traslados entre sus almacenes van en camiones azules.
 *   · Los camiones naranjas van de un país a otro. Rutas, naves y países se pulsan: el detalle lo cuenta el panel de al lado.
 * Los camiones van de lado, en 3D, sin girar con la ruta (se dan la vuelta si van hacia la izquierda), despacio y pocos: uno por ruta (dos
 * si lleva 50 o más) y, dentro de un país, solo en sus cuatro rutas más grandes. Con «reducir movimiento», ni camiones andando ni zoom
 * animado. Las medidas van en píxeles de pantalla aproximados (`u` = unidades del lienzo por píxel), con el encuadre de destino.
 * EE. UU. y México (mismo día) son el mismo mapa con estados en vez de países (lib/fba/almacenes/mapas.ts): lo dice `foto.zona`.
 * Al pasar el ratón por un país o una nave sale una ficha (HTML, fuera de la máscara del mapa). Con `lleno`, el mapa ocupa todo el alto
 * que le den y la cámara encuadra con la proporción de la caja, no con la del lienzo. Desde el 23 dic 2026 va siempre así: la pestaña le
 * da una caja del alto de la pantalla y la pantalla completa, el resto.
 */

export interface MapaAlmacenesProps {
  foto: FotoAlmacenes
  flujos: readonly FlujoEntrePaises[]
  internos: readonly FlujoEntreAlmacenes[]
  dentro: Readonly<Record<string, number>>
  pais: string | null
  onPais: (pais: string | null) => void
  /** 'P:ES>IT' (entre países) o 'A:ZAZ1>MAD7' (entre almacenes) */
  ruta: string | null
  onRuta: (ruta: string | null) => void
  almacen: string | null
  onAlmacen: (centro: string | null) => void
  /** Ocupa todo el alto del padre (pantalla ampliada) */
  lleno?: boolean
}

const ANCHO_VISTO = 860
/** Cuánto mar se pinta alrededor del lienzo (unidades del lienzo): una caja muy ancha deja ver los lados */
const MAR = 1200
/** Lo que la cámara puede bajar del lienzo (la tierra de fondo se difumina antes de acabar) */
const BAJO_EL_LIENZO = 110

type Caja = [number, number, number, number]
type Punto = readonly [number, number]

/** Un recuadro con margen, en la proporción del lienzo y sin salirse de él */
function ajustar(lienzo: MapaDeZona['lienzo'] & { proporcion?: number }, x0: number, y0: number, x1: number, y1: number, minimo: number): Caja {
  const PROPORCION = lienzo.proporcion ?? lienzo.ancho / lienzo.alto
  let w = Math.max(x1 - x0, minimo)
  let h = Math.max(y1 - y0, w / PROPORCION)
  w = Math.max(w, h * PROPORCION)
  h = w / PROPORCION
  if (lienzo.proporcion == null) {
    w = Math.min(w, lienzo.ancho)
    h = Math.min(h, lienzo.alto)
  } else if (h > lienzo.alto) {
    // Ampliado (caja más ancha que el lienzo): se guarda la proporción de la caja y se deja ver el mar de los lados
    h = lienzo.alto
    w = h * PROPORCION
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const x = w >= lienzo.ancho ? cx - w / 2 : Math.min(Math.max(cx - w / 2, 0), lienzo.ancho - w)
  // Con la caja medida, la vista puede bajar un poco del lienzo: abajo va la leyenda
  const bajo = lienzo.proporcion == null ? 0 : BAJO_EL_LIENZO
  const y = h >= lienzo.alto ? cy - h / 2 : Math.min(Math.max(cy - h / 2, 0), lienzo.alto - h + bajo)
  return [x, y, w, h]
}

/**
 * La vista de toda la zona: los países con algo ENTEROS (su caja, no su centro: antes España, Italia o Polonia salían cortadas), con
 * aire arriba para los carteles y los controles, y abajo para la leyenda (23 dic 2026, «hay mucho zoom»).
 */
function encuadreGeneral(mapa: MapaDeZona & { lienzo: { proporcion?: number } }, paises: readonly string[]): Caja {
  const cajas = paises.map((p) => mapa.regiones[p]?.caja).filter(Boolean) as ReadonlyArray<readonly [number, number, number, number]>
  if (!cajas.length) return ajustar(mapa.lienzo, 0, 0, mapa.lienzo.ancho, mapa.lienzo.alto, 0)
  const x0 = Math.min(...cajas.map((c) => c[0]))
  const y0 = Math.min(...cajas.map((c) => c[1]))
  const x1 = Math.max(...cajas.map((c) => c[0] + c[2]))
  const y1 = Math.max(...cajas.map((c) => c[1] + c[3]))
  return ajustar(mapa.lienzo, x0 - 50, y0 - 85, x1 + 50, y1 + 60, 560)
}

function encuadrePais(mapa: MapaDeZona & { lienzo: { proporcion?: number } }, pais: string, puntos: readonly Punto[]): Caja {
  const [x, y, w, h] = mapa.regiones[pais].caja
  const xs = [x, x + w, ...puntos.map((p) => p[0])]
  const ys = [y, y + h, ...puntos.map((p) => p[1])]
  const mx = Math.max(w, h) * 0.22
  return ajustar(mapa.lienzo, Math.min(...xs) - mx, Math.min(...ys) - mx * 1.4, Math.max(...xs) + mx, Math.max(...ys) + mx, 160)
}

const DURACION_CAMARA = 1100
const CURVA_CAMARA = cubicBezier(0.22, 1, 0.36, 1)

/** La vista más pequeña, con la forma de la caja, que contiene las dos (la de salida y la de llegada de la cámara) */
function abarcar(a: Caja, b: Caja, proporcion: number): Caja {
  let x = Math.min(a[0], b[0])
  let y = Math.min(a[1], b[1])
  let w = Math.max(a[0] + a[2], b[0] + b[2]) - x
  let h = Math.max(a[1] + a[3], b[1] + b[3]) - y
  if (w / h < proporcion) {
    const nw = h * proporcion
    x -= (nw - w) / 2
    w = nw
  } else {
    const nh = w / proporcion
    y -= (nh - h) / 2
    h = nh
  }
  return [x, y, w, h]
}

/** La curva de A a B, arqueada hacia un lado según el sentido (ida y vuelta no se pisan) y un poco hacia arriba (vuela sobre el mapa) */
function curva(a: Punto, b: Punto, arco = 0.22) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const largo = Math.hypot(dx, dy) || 1
  const c: [number, number] = [(a[0] + b[0]) / 2 + (dy / largo) * largo * arco, (a[1] + b[1]) / 2 - (dx / largo) * largo * arco - largo * 0.12]
  const en = (t: number): [number, number] => [
    (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
    (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
  ]
  return { d: `M${a[0]},${a[1]} Q${c[0]},${c[1]} ${b[0]},${b[1]}`, largo, en, izquierda: b[0] < a[0] }
}

const pts = (u: number, l: ReadonlyArray<readonly [number, number]>) => l.map(([x, y]) => `${(x * u).toFixed(2)},${(y * u).toFixed(2)}`).join(' ')

/**
 * Un camión en 3D visto de lado y un poco desde arriba (remolque del color de la ruta, cabina blanca), mirando a la derecha, con las
 * ruedas en el suelo (y = 0). ~36 px de largo a escala 1.
 */
function Camion({ u, color, izquierda = false }: { u: number; color: string; izquierda?: boolean }) {
  const ex = 4.5
  const ey = -3.2
  const [x0, x1, y0, y1] = [-17, 4, -12.5, -2.6]
  const lado = `color-mix(in srgb, ${color} 84%, #000)`
  const techo = `color-mix(in srgb, ${color} 60%, #fff)`
  const testa = `color-mix(in srgb, ${color} 55%, #000)`
  const vidrio = '#273240'
  return (
    <g transform={izquierda ? 'scale(-1 1)' : undefined}>
      <ellipse cx={(ex / 2) * u} cy={0.3 * u} rx={19.5 * u} ry={3.3 * u} fill="#000" opacity={0.4} />
      <rect x={-16.6 * u} y={-3.1 * u} width={31.4 * u} height={1.5 * u} fill="#101215" />
      {/* El remolque */}
      <polygon points={pts(u, [[x1, y0], [x1 + ex, y0 + ey], [x1 + ex, y1 + ey], [x1, y1]])} fill={testa} />
      <polygon points={pts(u, [[x0, y0], [x1, y0], [x1 + ex, y0 + ey], [x0 + ex, y0 + ey]])} fill={techo} />
      <rect x={x0 * u} y={y0 * u} width={(x1 - x0) * u} height={(y1 - y0) * u} fill={lado} />
      {[-13, -9, -5, -1].map((x) => (
        <line key={x} x1={x * u} y1={(y0 + 0.8) * u} x2={x * u} y2={(y1 - 0.8) * u} stroke="#000" strokeOpacity={0.14} strokeWidth={0.7 * u} />
      ))}
      <line x1={(x0 + 0.4) * u} y1={(y0 + 0.5) * u} x2={(x1 - 0.4) * u} y2={(y0 + 0.5) * u} stroke="#fff" strokeOpacity={0.3} strokeWidth={0.6 * u} />
      {/* La cabina */}
      <polygon points={pts(u, [[5.2, -9.6], [11, -9.6], [11 + ex, -9.6 + ey], [5.2 + ex, -9.6 + ey]])} fill="#ffffff" />
      <polygon points={pts(u, [[11, -9.6], [14.6, -5.8], [14.6 + ex, -5.8 + ey], [11 + ex, -9.6 + ey]])} fill={vidrio} />
      <polygon points={pts(u, [[14.6, -5.8], [14.6, -2.6], [14.6 + ex, -2.6 + ey], [14.6 + ex, -5.8 + ey]])} fill="#aab3bc" />
      <polygon points={pts(u, [[5.2, -9.6], [11, -9.6], [14.6, -5.8], [14.6, -2.6], [5.2, -2.6]])} fill="#e6eaee" />
      <polygon points={pts(u, [[8.4, -8.7], [10.6, -8.7], [12.9, -6.2], [8.4, -6.2]])} fill={vidrio} />
      <rect x={13.4 * u} y={-4.2 * u} width={1.2 * u} height={0.9 * u} rx={0.3 * u} fill="#f6f7f8" />
      {/* Las ruedas */}
      {[-14, -10.5, 0.6, 11.4].map((x) => (
        <g key={x}>
          <circle cx={x * u} cy={-1.7 * u} r={2.05 * u} fill="#14171b" />
          <circle cx={x * u} cy={-1.7 * u} r={0.8 * u} fill="#8a939d" />
        </g>
      ))}
    </g>
  )
}

/** Los camiones de una ruta: andando (repartidos a lo largo, despacio) o quietos con «reducir movimiento» */
function Camiones({ c, n, dur, u, color, quieto }: { c: ReturnType<typeof curva>; n: number; dur: number; u: number; color: string; quieto: boolean }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        if (quieto) {
          const [x, y] = c.en((i + 1) / (n + 1))
          return (
            <g key={i} transform={`translate(${x},${y})`} pointerEvents="none">
              <Camion u={u} color={color} izquierda={c.izquierda} />
            </g>
          )
        }
        const empieza = `${(-i * dur) / n}s`
        return (
          <g key={i} opacity={0} pointerEvents="none">
            <animateMotion dur={`${dur}s`} repeatCount="indefinite" begin={empieza} path={c.d} />
            <animate attributeName="opacity" dur={`${dur}s`} repeatCount="indefinite" begin={empieza} values="0;1;1;0" keyTimes="0;0.1;0.88;1" />
            <Camion u={u} color={color} izquierda={c.izquierda} />
          </g>
        )
      })}
    </>
  )
}

/** Medidas de la nave (en px): fondo hacia arriba a la derecha y lo que sube el tejado */
const NAVE = { fx: 9, fy: -5.5, tejado: 4 }

/** Una nave logística crece a lo ancho, no hacia arriba: la de más stock es la más larga (y algo más alta) */
const medidasDeNave = (unidades: number, maximo: number) => {
  if (unidades <= 0) return { ancho: 14, alto: 5 }
  const t = Math.sqrt(unidades / maximo)
  return { ancho: 16 + 22 * t, alto: 7 + 9 * t }
}

/**
 * Un almacén de Amazon en 3D: nave con tejado a dos aguas, fachada con ventanas y dos muelles de carga. (x, y) es el centro de la planta
 * en el suelo. A 0 unidades, baja y apagada; con stock en traslado, una franja naranja bajo el tejado.
 */
function Nave({ x, y, u, ancho, alto, vacia, enTraslado, elegida }: { x: number; y: number; u: number; ancho: number; alto: number; vacia: boolean; enTraslado: boolean; elegida: boolean }) {
  const { fx, fy, tejado: r } = NAVE
  const w = ancho
  const H = alto
  const iz = -w / 2
  const de = w / 2
  const puerta = Math.min(H * 0.6, 6)
  // Más muelles cuanto más larga
  const muelles = Math.max(2, Math.floor((w - 4) / 6))
  const paso = (w - 4) / muelles
  return (
    <g transform={`translate(${x - (fx / 2) * u},${y - (fy / 2) * u})`}>
      <polygon points={pts(u, [[iz + 1, 0.5], [de + 4, 0.5], [de + fx + 7, fy + 1], [iz + fx + 3, fy + 1]])} fill="#000" opacity={0.32} />
      <polygon points={pts(u, [[de, 0], [de + fx, fy], [de + fx, -H + fy], [de, -H]])} fill={vacia ? '#383e45' : '#8a949f'} />
      <polygon points={pts(u, [[iz, -H], [0, -H - r], [fx, -H - r + fy], [iz + fx, -H + fy]])} fill={vacia ? '#2c3137' : '#4a545f'} />
      <polygon points={pts(u, [[0, -H - r], [de, -H], [de + fx, -H + fy], [fx, -H - r + fy]])} fill={vacia ? '#363c43' : '#6e7a86'} />
      <line x1={0} y1={(-H - r) * u} x2={fx * u} y2={(-H - r + fy) * u} stroke={vacia ? '#4a5159' : '#b3bcc5'} strokeWidth={0.6 * u} />
      <polygon
        points={pts(u, [[iz, 0], [de, 0], [de, -H], [0, -H - r], [iz, -H]])}
        fill={vacia ? '#535b64' : 'url(#almacenes-fachada)'}
        stroke={elegida ? 'var(--ls-acc)' : 'none'}
        strokeWidth={1.3 * u}
        strokeLinejoin="round"
      />
      {enTraslado && <rect x={iz * u} y={-H * u} width={w * u} height={1.5 * u} fill="var(--ls-acc)" />}
      {!vacia && H > 10 && <rect x={(iz + 1.6) * u} y={(-H + 2.2) * u} width={(w - 3.2) * u} height={1.4 * u} rx={0.3 * u} fill="#2a3440" />}
      {Array.from({ length: muelles }, (_, i) => {
        const dx = iz + 2 + i * paso + (paso - 4) / 2
        return (
          <g key={i}>
            <rect x={dx * u} y={-puerta * u} width={4 * u} height={puerta * u} fill={vacia ? '#40464d' : '#4a535e'} />
            <line x1={dx * u} y1={-puerta * 0.66 * u} x2={(dx + 4) * u} y2={-puerta * 0.66 * u} stroke="#000" strokeOpacity={0.22} strokeWidth={0.5 * u} />
            <line x1={dx * u} y1={-puerta * 0.33 * u} x2={(dx + 4) * u} y2={-puerta * 0.33 * u} stroke="#000" strokeOpacity={0.22} strokeWidth={0.5 * u} />
          </g>
        )
      })}
    </g>
  )
}

/** Dónde se pinta cada almacén de un país: su ciudad si se conoce, y si no, en corro alrededor del centro del país */
function puntosDeAlmacenes(mapa: MapaDeZona, pais: string, almacenes: readonly AlmacenFba[]): Map<string, Punto> {
  const m = new Map<string, Punto>()
  const ancla = mapa.regiones[pais]?.ancla
  if (!ancla) return m
  const [, , w, h] = mapa.regiones[pais].caja
  const lado = Math.min(w, h)
  // Varios almacenes de la misma ciudad (MAD4, MAD6, MAD7…): alrededor de ella, sin ponerse uno encima del otro
  const CORRO: ReadonlyArray<readonly [number, number]> = [[0, 0], [1.2, 0.6], [-1.2, 0.6], [0, 1.25], [1.2, -0.6], [-1.2, -0.6], [0, -1.25]]
  const vistos = new Map<string, number>()
  const sueltos: string[] = []
  for (const a of almacenes) {
    const ciudad = lugarDelAlmacen(mapa, a.centro)
    if (ciudad && ciudad.pais === pais) {
      const sitio = ciudad.punto.join(',')
      const k = vistos.get(sitio) ?? 0
      vistos.set(sitio, k + 1)
      const [ox, oy] = CORRO[k % CORRO.length]
      const paso = lado * 0.055 * (1 + Math.floor(k / CORRO.length))
      m.set(a.centro, [ciudad.punto[0] + ox * paso, ciudad.punto[1] + oy * paso])
    } else sueltos.push(a.centro)
  }
  // Los de código desconocido, en corro alrededor del centro del país, en el primer hueco que no esté pegado a otro almacén
  const separacion = lado * 0.1
  const libre = (q: Punto) => Array.from(m.values()).every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) >= separacion)
  for (const c of sueltos) {
    let puesto: Punto | null = null
    for (const r of [0.2, 0.28, 0.36]) {
      for (let k = 0; k < 12 && !puesto; k++) {
        const ang = -Math.PI / 2 + (k * Math.PI) / 6
        const q: Punto = [ancla[0] + Math.cos(ang) * lado * r, ancla[1] + Math.sin(ang) * lado * r * 0.85]
        if (libre(q)) puesto = q
      }
      if (puesto) break
    }
    m.set(c, puesto ?? ancla)
  }
  return m
}

type Ficha = { x: number; y: number; tipo: 'region' | 'nave'; clave: string }

/**
 * La tierra de fondo acaba en seco en los lados del lienzo: con una caja más ancha que él, se vería el corte. Se tapa con franjas del
 * mismo mar (su degradado va en coordenadas del lienzo, así que el color coincide punto a punto) cada vez más opacas. Antes era una
 * <mask> de SVG y, al hacer zoom, Chrome se quedaba sin memoria gráfica repintándola en cada fotograma: parpadeos negros (24 dic 2026).
 */
function BordesDifuminados({ ancho, alto, u }: { ancho: number; alto: number; u: number }) {
  const PASOS = 12
  // Cada franja va desde su línea hasta el borde (se apilan): la k-ésima con opacidad 1/(PASOS−k) deja tapado k+1 de cada PASOS.
  // La rejilla, en franjas sueltas con lo tapado hasta ahí, para que no se corte donde el mar la cubre.
  const mar: Array<{ x: number; y: number; w: number; h: number; o: number }> = []
  const rejilla: Array<{ x: number; y: number; w: number; h: number; o: number }> = []
  const paso = (a: number, b: number, k: number) => a + ((b - a) * k) / PASOS
  for (let k = 0; k < PASOS; k++) {
    const o = 1 / (PASOS - k)
    const tapado = (k + 1) / PASOS
    // Derecha: de 0,88 a 1 del ancho
    const xd = paso(ancho * 0.88, ancho, k)
    mar.push({ x: xd, y: -20, w: ancho + 20 - xd, h: alto + 40, o })
    rejilla.push({ x: xd, y: -20, w: (ancho * 0.12) / PASOS, h: alto + 40, o: tapado })
    // Abajo: de 0,9 a 1 del alto
    const yb = paso(alto * 0.9, alto, k)
    mar.push({ x: -20, y: yb, w: ancho + 40, h: alto + 20 - yb, o })
    rejilla.push({ x: -20, y: yb, w: ancho + 40, h: (alto * 0.1) / PASOS, o: tapado })
    // Izquierda: de 0,05 del ancho a 0
    const xi = paso(ancho * 0.05, 0, k)
    mar.push({ x: -20, y: -20, w: xi + 20, h: alto + 40, o })
    rejilla.push({ x: xi - (ancho * 0.05) / PASOS, y: -20, w: (ancho * 0.05) / PASOS, h: alto + 40, o: tapado })
  }
  // Más allá de la última línea todo es mar: la rejilla entera
  rejilla.push({ x: ancho, y: -20, w: 20, h: alto + 40, o: 1 }, { x: -20, y: alto, w: ancho + 40, h: 20, o: 1 }, { x: -20, y: -20, w: 20, h: alto + 40, o: 1 })
  return (
    <g aria-hidden>
      <defs>
        <pattern id="almacenes-rejilla" patternUnits="userSpaceOnUse" x={0} y={0} width={50} height={50}>
          <path d="M0 0V50M50 0V50M0 0H50M0 50H50" stroke="#ffffff" strokeOpacity={0.022} strokeWidth={0.8 * u} fill="none" />
        </pattern>
      </defs>
      <g fill="url(#almacenes-mar)">
        {mar.map((f, i) => (
          <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} fillOpacity={f.o} />
        ))}
      </g>
      <g fill="url(#almacenes-rejilla)">
        {rejilla.map((f, i) => (
          <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} fillOpacity={f.o} />
        ))}
      </g>
    </g>
  )
}

export function MapaAlmacenes({ foto, flujos, internos, dentro, pais, onPais, ruta, onRuta, almacen, onAlmacen, lleno = false }: MapaAlmacenesProps) {
  const quieto = !!useReducedMotion()
  const [encima, setEncima] = useState<string | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const [ficha, setFicha] = useState<Ficha | null>(null)
  const zona = MAPAS[foto.zona] ?? MAPAS.europa
  const REGIONES = zona.regiones

  // Ampliado: la cámara encuadra con la proporción de la caja (más ancha que el lienzo) para llenarla
  const [proporcion, setProporcion] = useState<number | null>(null)
  const [anchoVisto, setAnchoVisto] = useState(ANCHO_VISTO)
  useEffect(() => {
    if (!lleno || !caja.current) {
      setProporcion(null)
      setAnchoVisto(ANCHO_VISTO)
      return
    }
    const el = caja.current
    const medir = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        setProporcion(r.width / r.height)
        // Los carteles y las naves miden lo mismo en pantalla, se vea el mapa como se vea (sin pasar de 1,4 veces lo normal)
        setAnchoVisto(Math.min(r.width, ANCHO_VISTO * 1.4))
      }
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [lleno])
  const mapa = useMemo(() => (proporcion ? { ...zona, lienzo: { ...zona.lienzo, proporcion } } : zona), [zona, proporcion])

  const mover = (tipo: Ficha['tipo'], clave: string) => (e: React.MouseEvent) => {
    const r = caja.current?.getBoundingClientRect()
    if (r) setFicha({ x: e.clientX - r.left, y: e.clientY - r.top, tipo, clave })
  }
  const salir = () => setFicha(null)

  const stock = useMemo(() => new Map(foto.paises.map((p) => [p.pais, p.unidades])), [foto.paises])
  const maximo = Math.max(1, ...foto.paises.map((p) => p.unidades))
  const conAlgo = useMemo(() => {
    const s = new Set<string>(foto.paises.map((p) => p.pais))
    for (const f of flujos) {
      s.add(f.de)
      s.add(f.a)
    }
    for (const p of Object.keys(dentro)) if (dentro[p] > 0) s.add(p)
    return Array.from(s).filter((p) => REGIONES[p])
  }, [foto.paises, flujos, dentro, REGIONES])

  // Los almacenes del país abierto (también los que se han quedado a 0 pero salen en un traslado: sin ellos la ruta no tendría de dónde salir)
  const almacenesDelPais = useMemo(() => {
    if (!pais) return []
    const con = foto.almacenes.filter((a) => a.pais === pais && (a.unidades > 0 || a.enTraslado > 0))
    const vistos = new Set(con.map((a) => a.centro))
    for (const f of internos) {
      if (f.pais !== pais) continue
      for (const c of [f.de, f.a]) {
        if (vistos.has(c)) continue
        vistos.add(c)
        con.push(foto.almacenes.find((a) => a.centro === c) ?? { centro: c, pais, unidades: 0, porSku: {}, enTraslado: 0, enTrasladoPorSku: {} })
      }
    }
    return con
  }, [foto.almacenes, internos, pais])
  const puntos = useMemo(() => (pais ? puntosDeAlmacenes(mapa, pais, almacenesDelPais) : new Map<string, Punto>()), [mapa, pais, almacenesDelPais])

  const destino: Caja = useMemo(() => (pais && REGIONES[pais] ? encuadrePais(mapa, pais, Array.from(puntos.values())) : encuadreGeneral(mapa, conAlgo)), [mapa, REGIONES, pais, puntos, conAlgo])
  const u = destino[2] / anchoVisto

  // La cámara. Antes se animaba el viewBox fotograma a fotograma: Chrome tenía que volver a pintar el mapa entero ~60 veces por segundo y,
  // en una caja grande, no llegaba y enseñaba trozos en negro (24 dic 2026). Ahora se pinta UNA vez con una vista que abarca el punto de
  // salida y el de llegada, y lo que se anima es un `transform` del SVG, que mueve el compositor sin repintar. Al acabar se pone el
  // viewBox de llegada y se quita el transform (un solo repintado, nítido).
  const actual = useRef<Caja>(destino)
  useLayoutEffect(() => {
    svg.current?.setAttribute('viewBox', actual.current.join(' '))
  }, [])
  useLayoutEffect(() => {
    const el = svg.current
    if (!el) return
    const desde = actual.current
    // Mientras la cámara se mueve, quietas las rutas, los camiones y las transiciones de dentro del mapa: cada fotograma suyo obligaba a
    // Chrome a repintar trozos grandes del mapa ampliado y, en pantalla completa, no le daba tiempo (fotogramas en negro)
    const quietas = (si: boolean) => {
      if (si) {
        el.setAttribute('data-camara', '')
        el.pauseAnimations()
      } else {
        el.removeAttribute('data-camara')
        el.unpauseAnimations()
      }
    }
    const poner = (c: Caja) => {
      actual.current = c
      el.setAttribute('viewBox', c.join(' '))
      el.style.transform = ''
      el.style.willChange = ''
      quietas(false)
    }
    const W = el.clientWidth
    const H = el.clientHeight
    const forma = (c: Caja) => c[2] / c[3]
    const igual = desde.every((v, i) => Math.abs(v - destino[i]) < 0.01)
    // Sin animación: «reducir movimiento», sin medidas, o la caja ha cambiado de forma (pantalla completa, ventana): se salta
    if (quieto || !W || !H || igual || Math.abs(forma(desde) / forma(destino) - 1) > 0.01) {
      poner(destino)
      return
    }
    const vista = abarcar(desde, destino, W / H)
    const k = W / vista[2]
    const transformar = (v: Caja) => {
      const s = vista[2] / v[2]
      return `translate(${(s * k * (vista[0] - v[0])).toFixed(2)}px, ${(s * k * (vista[1] - v[1])).toFixed(2)}px) scale(${s.toFixed(5)})`
    }
    const entre = (t: number) => desde.map((v, i) => v + (destino[i] - v) * t) as Caja
    // Fotogramas clave a lo largo del mismo camino que seguía el viewBox (x, y y ancho en línea recta), con la curva de siempre encima
    const PASOS = 16
    const claves = Array.from({ length: PASOS + 1 }, (_, i) => ({ offset: i / PASOS, transform: transformar(entre(i / PASOS)) }))
    // Primero se deja pintada la vista nueva con la cámara aún donde estaba (se ve igual que antes) y solo entonces se mueve: si el
    // movimiento empieza mientras Chrome todavía pinta, enseña la caja vacía (negra) un instante, sobre todo al alejarse
    quietas(true)
    el.style.transformOrigin = '0 0'
    el.style.willChange = 'transform'
    el.setAttribute('viewBox', vista.join(' '))
    el.style.transform = claves[0].transform
    let anim: Animation | null = null
    let acabada = false
    let espera = requestAnimationFrame(() => {
      espera = requestAnimationFrame(() => {
        anim = el.animate(claves, { duration: DURACION_CAMARA, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' })
        anim.onfinish = () => {
          acabada = true
          anim?.cancel()
          poner(destino)
        }
      })
    })
    return () => {
      if (acabada) return
      cancelAnimationFrame(espera)
      // Cambio a mitad de camino: se sigue desde donde se ve ahora
      const t = anim ? CURVA_CAMARA(Math.min(1, Number(anim.currentTime ?? 0) / DURACION_CAMARA)) : 0
      anim?.cancel()
      poner(entre(t))
    }
  }, [destino, quieto])

  /** Lo que se levanta cada país (en unidades del lienzo) */
  const levante = (iso: string, conHover = true) => {
    const n = stock.get(iso) ?? 0
    const base = n > 0 ? 7 + 22 * Math.sqrt(n / maximo) : 0
    return (base + (pais === iso ? 8 : conHover && encima === iso && n > 0 ? 4 : 0)) * u
  }
  const color = (iso: string) => {
    const t = Math.sqrt((stock.get(iso) ?? 0) / maximo)
    return `color-mix(in srgb, var(--ls-mod-remesas) ${Math.round(22 + 48 * t)}%, #1b2128)`
  }
  const enfocado = (iso: string) => !pais || pais === iso
  const elevado = (iso: string): Punto => {
    const a = REGIONES[iso].ancla
    return [a[0], a[1] - levante(iso)]
  }

  const levantados = conAlgo.filter((p) => (stock.get(p) ?? 0) > 0).sort((a, b) => REGIONES[a].ancla[1] - REGIONES[b].ancla[1])

  // Dónde va cada cartel: de más stock a menos, y si pisa a uno ya puesto, sube un piso (México: CDMX, Puebla y Querétaro están
  // pegados). La pastilla de «N entre almacenes» se quita si no cabe.
  const anchoCartel = (iso: string) => (24 + codigoCorto(iso).length * 11 + entero(stock.get(iso) ?? 0).length * 8.6) * u
  const carteles = new Map<string, { cy: number; movidas: boolean }>()
  // Lo ocupado por carteles y pastillas: el número de una ruta que caiga encima no se pinta (el camión sí)
  const cajas: Caja[] = []
  const choca = (b: Caja) => cajas.some((c) => b[0] < c[0] + c[2] && b[0] + b[2] > c[0] && b[1] < c[1] + c[3] && b[1] + b[3] > c[1])
  {
    const altoEt = 26 * u
    const orden = conAlgo.filter((iso) => iso !== pais && (stock.get(iso) ?? 0) > 0).sort((a, b) => (stock.get(b) ?? 0) - (stock.get(a) ?? 0))
    for (const iso of orden) {
      const [x, y] = elevado(iso)
      const ancho = anchoCartel(iso)
      let cy = y - 22 * u - altoEt / 2
      const caja = (): Caja => [x - ancho / 2 - 3 * u, cy - altoEt / 2 - 2 * u, ancho + 6 * u, altoEt + 4 * u]
      for (let k = 0; k < 6 && choca(caja()); k++) cy -= altoEt + 6 * u
      cajas.push(caja())
      let movidas = !pais && (dentro[iso] ?? 0) > 0
      if (movidas) {
        const am = (`${entero(dentro[iso] ?? 0)} entre almacenes`.length * 5.6 + 12) * u
        const pc: Caja = [x - am / 2, y + 14 * u - 7.5 * u, am, 15 * u]
        if (choca(pc)) movidas = false
        else cajas.push(pc)
      }
      carteles.set(iso, { cy, movidas })
    }
  }
  const planos = Object.keys(REGIONES).filter((p) => !levantados.includes(p))
  const maxFlujo = Math.max(1, ...flujos.map((f) => f.unidades))
  // Con muchas rutas (EE. UU.: 18 en un mes con 30 uds) solo las seis más grandes llevan cifra y camión; las demás, la línea
  const rotuladas = new Set(
    flujos
      .filter((f) => REGIONES[f.de] && REGIONES[f.a])
      .slice()
      .sort((a, b) => b.unidades - a.unidades)
      .slice(0, 6)
      .map((f) => `P:${f.de}>${f.a}`)
  )
  const internosDelPais = pais ? internos.filter((f) => f.pais === pais && puntos.has(f.de) && puntos.has(f.a)) : []
  const conCamion = new Set(internosDelPais.slice(0, 4).map((f) => `${f.de}>${f.a}`))
  const maxInterno = Math.max(1, ...internosDelPais.map((f) => f.unidades))
  const maxAlmacen = Math.max(1, ...almacenesDelPais.map((a) => a.unidades))

  // Cada nave con su etiqueta; las etiquetas que se pisarían suben (las de más stock se colocan primero y no se mueven)
  const naves = useMemo(() => {
    if (!pais) return []
    const n = stock.get(pais) ?? 0
    const h = ((n > 0 ? 7 + 22 * Math.sqrt(n / maximo) : 0) + 8) * u
    const lista = almacenesDelPais
      .map((a) => {
        const pt = puntos.get(a.centro)
        if (!pt) return null
        const base: Punto = [pt[0], pt[1] - h]
        const { ancho: anchoNave, alto } = medidasDeNave(a.unidades, maxAlmacen)
        const cima = base[1] - (alto + NAVE.tejado - NAVE.fy / 2) * u
        const texto = `${a.centro} · ${entero(a.unidades)}`
        return { a, base, alto, anchoNave, cima, texto, ancho: (texto.length * 6 + 14) * u, et: [base[0], cima - 13 * u] as [number, number] }
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
    const puestas: Array<{ x: number; y: number; w: number }> = []
    const altoEt = 19 * u
    for (const c of lista.slice().sort((x, y) => y.a.unidades - x.a.unidades)) {
      let y = c.et[1]
      for (let vuelta = 0; vuelta < 24; vuelta++) {
        const choca = puestas.find((p) => Math.abs(p.x - c.et[0]) < (p.w + c.ancho) / 2 + 3 * u && Math.abs(p.y - y) < altoEt + 3 * u)
        if (!choca) break
        // Un poco más de lo que se mira al chocar: con el mismo margen, el redondeo la dejaba chocando siempre con la misma
        y = choca.y - altoEt - 4 * u
      }
      c.et = [c.et[0], y]
      puestas.push({ x: c.et[0], y, w: c.ancho })
    }
    return lista.sort((x, y) => x.base[1] - y.base[1])
  }, [pais, almacenesDelPais, puntos, maxAlmacen, stock, maximo, u])

  const pulsar = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    fn()
  }

  return (
    <div ref={caja} className={cx('relative', lleno && 'h-full')}>
    <div
      className={cx('relative overflow-hidden', lleno && 'h-full')}
      style={{ maskImage: 'linear-gradient(to bottom, transparent 0, #000 10%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 10%)' }}
    >
      <div className={cx(lleno && 'h-full')}>
        <svg
          ref={svg}
          viewBox={destino.join(' ')}
          className={cx('block w-full select-none', lleno ? 'h-full' : 'h-auto')}
          style={{ transition: 'none' }}
          role="img"
          aria-label={`Mapa de ${mapa.textos.lugar} con el stock de Amazon de cada ${mapa.textos.region}, sus almacenes y los traslados`}
          onClick={() => {
            if (ruta) onRuta(null)
            else if (almacen) onAlmacen(null)
            else onPais(null)
          }}
        >
          <defs>
            <radialGradient id="almacenes-mar" gradientUnits="userSpaceOnUse" cx={mapa.lienzo.ancho / 2} cy={mapa.lienzo.alto * 0.32} r={mapa.lienzo.ancho}>
              <stop offset="0%" stopColor="#151b22" />
              <stop offset="100%" stopColor="#090b0e" />
            </radialGradient>
            <linearGradient id="almacenes-luz" x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity={0.18} />
              <stop offset="55%" stopColor="#fff" stopOpacity={0.03} />
              <stop offset="100%" stopColor="#000" stopOpacity={0.12} />
            </linearGradient>
            <linearGradient id="almacenes-fachada" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f1f4f7" />
              <stop offset="100%" stopColor="#b5bec7" />
            </linearGradient>
            <filter id="almacenes-sombra" x="-20%" y="-20%" width="140%" height="160%">
              <feDropShadow dx="0" dy={5 * u} stdDeviation={7 * u} floodColor="#000" floodOpacity={0.6} />
            </filter>
          </defs>
          <style>{`
            @keyframes almacenes-ruta { to { stroke-dashoffset: ${-24 * u}; } }
            .almacenes-ruta { animation: almacenes-ruta 3.2s linear infinite; }
            .almacenes-sube { transition: transform 500ms cubic-bezier(0.22, 1, 0.36, 1); }
            @media (prefers-reduced-motion: reduce) { .almacenes-ruta { animation: none; } .almacenes-sube { transition: none; } }
            svg[data-camara] * { animation-play-state: paused !important; transition: none !important; }
          `}</style>

          <rect x={-MAR} y={-MAR} width={mapa.lienzo.ancho + 2 * MAR} height={mapa.lienzo.alto + 2 * MAR} fill="url(#almacenes-mar)" />
          {/* Una rejilla muy tenue: da la sensación de tablero (sigue por el mar cuando la caja es más ancha que el lienzo) */}
          <g stroke="#ffffff" strokeOpacity={0.022} strokeWidth={0.8 * u}>
            {Array.from({ length: Math.round((mapa.lienzo.ancho + 2 * MAR) / 50) + 1 }, (_, i) => (
              <line key={`v${i}`} x1={i * 50 - MAR} y1={-MAR} x2={i * 50 - MAR} y2={mapa.lienzo.alto + MAR} />
            ))}
            {Array.from({ length: Math.round((mapa.lienzo.alto + 2 * MAR) / 50) + 1 }, (_, i) => (
              <line key={`h${i}`} x1={-MAR} y1={i * 50 - MAR} x2={mapa.lienzo.ancho + MAR} y2={i * 50 - MAR} />
            ))}
          </g>

          {/* La tierra sin stock: un canto fino */}
          <g filter="url(#almacenes-sombra)">
            <path d={mapa.fondo} fill="#0c0f13" transform={`translate(0 ${2.5 * u})`} />
            {planos.map((iso) => (
              <path key={iso} d={REGIONES[iso].d} fill="#0c0f13" transform={`translate(0 ${2.5 * u})`} />
            ))}
          </g>
          <path d={mapa.fondo} fill="#171b21" stroke="#22272f" strokeWidth={0.6 * u} />
          {planos.map((iso) => (
            <path key={iso} d={REGIONES[iso].d} fill={pais ? '#15191e' : '#1b2027'} stroke="#29303a" strokeWidth={0.7 * u} />
          ))}
          <BordesDifuminados ancho={mapa.lienzo.ancho} alto={mapa.lienzo.alto} u={u} />

          {/* Los países con stock, levantados */}
          {levantados.map((iso) => {
            const p = REGIONES[iso]
            const h = levante(iso)
            const capas = Math.min(14, Math.max(3, Math.round(h / u / 2)))
            const activo = pais === iso || encima === iso
            return (
              <g
                key={iso}
                opacity={enfocado(iso) ? 1 : 0.45}
                className="cursor-pointer transition-opacity duration-500"
                onMouseEnter={() => setEncima(iso)}
                onMouseMove={mover('region', iso)}
                onMouseLeave={() => {
                  setEncima(null)
                  salir()
                }}
                onClick={pulsar(() => {
                  onRuta(null)
                  onAlmacen(null)
                  onPais(pais === iso ? null : iso)
                })}
              >
                <path d={p.d} fill="#05070a" filter="url(#almacenes-sombra)" />
                {Array.from({ length: capas }, (_, k) => (
                  <path
                    key={k}
                    d={p.d}
                    className="almacenes-sube"
                    style={{ transform: `translateY(${(-h * k) / capas}px)` }}
                    fill={`color-mix(in srgb, ${color(iso)} ${Math.round(40 + (k / capas) * 22)}%, #05070a)`}
                  />
                ))}
                <g className="almacenes-sube" style={{ transform: `translateY(${-h}px)` }}>
                  <path d={p.d} fill={color(iso)} stroke={activo ? 'var(--ls-t1)' : 'color-mix(in srgb, var(--ls-mod-remesas) 55%, #ffffff)'} strokeOpacity={activo ? 0.9 : 0.35} strokeWidth={(activo ? 1.6 : 0.8) * u} />
                  <path d={p.d} fill="url(#almacenes-luz)" pointerEvents="none" />
                </g>
              </g>
            )
          })}

          {/* Entre países: rutas naranjas con camiones */}
          {flujos.map((f) => {
            if (!REGIONES[f.de] || !REGIONES[f.a]) return null
            const c = curva(elevado(f.de), elevado(f.a))
            const clave = `P:${f.de}>${f.a}`
            const elegida = ruta === clave
            const visible = (!pais || pais === f.de || pais === f.a) && (!ruta || elegida)
            const grosor = (1.2 + 2.2 * Math.sqrt(f.unidades / maxFlujo)) * u * (elegida ? 1.5 : 1)
            const medio = c.en(0.5)
            const etiqueta = `${entero(f.unidades)} ${f.unidades === 1 ? 'ud' : 'uds'}`
            const anchoEt = (etiqueta.length * 6.2 + 14) * u
            const conRotulo = elegida || rotuladas.has(clave) || (!!pais && (pais === f.de || pais === f.a))
            return (
              <g key={clave} opacity={visible ? 1 : 0.1} className="cursor-pointer transition-opacity duration-300" onClick={pulsar(() => onRuta(elegida ? null : clave))}>
                <path d={c.d} fill="none" stroke="var(--ls-acc)" strokeOpacity={elegida ? 0.3 : 0.12} strokeWidth={grosor + 5 * u} strokeLinecap="round" />
                <path d={c.d} fill="none" stroke="var(--ls-acc)" strokeOpacity={0.85} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={`${5 * u} ${7 * u}`} className="almacenes-ruta" />
                <path d={c.d} fill="none" stroke="transparent" strokeWidth={16 * u} />
                {conRotulo && <Camiones c={c} n={f.unidades >= 50 ? 2 : 1} dur={Math.min(20, Math.max(9, c.largo / u / 32))} u={u * 0.85} color="#ff7a1f" quieto={quieto} />}
                {conRotulo && (elegida || !choca([medio[0] - anchoEt / 2, medio[1] - 27.5 * u, anchoEt, 19 * u])) && (
                  <g transform={`translate(${medio[0]},${medio[1] - 18 * u})`}>
                    <rect x={-anchoEt / 2} y={-9.5 * u} width={anchoEt} height={19 * u} rx={6 * u} fill={elegida ? 'var(--ls-acc)' : 'var(--ls-sup)'} stroke={elegida ? 'var(--ls-acc)' : 'var(--ls-linea2)'} strokeWidth={0.8 * u} />
                    <text textAnchor="middle" y={4 * u} fontSize={11 * u} fontWeight={600} fill={elegida ? '#14161a' : 'var(--ls-t1)'} className="tabular-nums">
                      {etiqueta}
                    </text>
                  </g>
                )}
                <title>{`${REGIONES[f.de].nombre} → ${REGIONES[f.a].nombre}: ${etiqueta}`}</title>
              </g>
            )
          })}

          {/* Dentro del país abierto: los traslados entre sus almacenes (camión solo en las cuatro rutas más grandes) */}
          {internosDelPais.map((f) => {
            const h = levante(pais!, false)
            const a = puntos.get(f.de)!
            const b = puntos.get(f.a)!
            const c = curva([a[0], a[1] - h], [b[0], b[1] - h], 0.3)
            const clave = `A:${f.de}>${f.a}`
            const elegida = ruta === clave
            // Con un almacén elegido, solo se ven claras sus rutas
            const visible = ruta ? elegida : !almacen || f.de === almacen || f.a === almacen
            const grosor = (0.9 + 1.8 * Math.sqrt(f.unidades / maxInterno)) * u * (elegida ? 1.6 : 1)
            return (
              <g key={clave} opacity={visible ? 1 : 0.12} className="cursor-pointer transition-opacity duration-300" onClick={pulsar(() => onRuta(elegida ? null : clave))}>
                <path d={c.d} fill="none" stroke="var(--ls-mod-remesas)" strokeOpacity={elegida ? 0.95 : 0.6} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={`${4 * u} ${6 * u}`} className="almacenes-ruta" />
                <path d={c.d} fill="none" stroke="transparent" strokeWidth={14 * u} />
                {(conCamion.has(`${f.de}>${f.a}`) || elegida) && <Camiones c={c} n={1} dur={Math.min(16, Math.max(8, c.largo / u / 24))} u={u * 0.62} color="#2fc9e2" quieto={quieto} />}
                <title>{`${f.de} → ${f.a}: ${entero(f.unidades)} uds`}</title>
              </g>
            )
          })}

          {/* Las naves de los almacenes del país abierto, de atrás adelante; encima, sus etiquetas sin pisarse */}
          {pais &&
            naves.map((c) => {
              const elegida = almacen === c.a.centro
              return (
                <g key={c.a.centro} className="cursor-pointer" opacity={!almacen || elegida ? 1 : 0.5} onClick={pulsar(() => onAlmacen(elegida ? null : c.a.centro))} onMouseMove={mover('nave', c.a.centro)} onMouseLeave={salir}>
                  <Nave x={c.base[0]} y={c.base[1]} u={u} ancho={c.anchoNave} alto={c.alto} vacia={c.a.unidades <= 0} enTraslado={c.a.enTraslado > 0} elegida={elegida} />
                </g>
              )
            })}
          {pais &&
            naves.map((c) => {
              const elegida = almacen === c.a.centro
              return (
                <g key={`e-${c.a.centro}`} className="cursor-pointer" opacity={!almacen || elegida ? 1 : 0.5} onClick={pulsar(() => onAlmacen(elegida ? null : c.a.centro))} onMouseMove={mover('nave', c.a.centro)} onMouseLeave={salir}>
                  {c.et[1] + 9.5 * u < c.cima - 3 * u && <line x1={c.base[0]} y1={c.cima - 1 * u} x2={c.et[0]} y2={c.et[1] + 9.5 * u} stroke="var(--ls-t4)" strokeWidth={0.8 * u} />}
                  <g transform={`translate(${c.et[0]},${c.et[1]})`}>
                    <rect x={-c.ancho / 2} y={-9.5 * u} width={c.ancho} height={19 * u} rx={6 * u} fill="var(--ls-sup)" stroke={elegida ? 'var(--ls-acc)' : 'var(--ls-linea2)'} strokeWidth={(elegida ? 1.3 : 0.8) * u} />
                    <text textAnchor="middle" y={4 * u} fontSize={10.5 * u} fontWeight={600} fill={c.a.unidades > 0 ? 'var(--ls-t1)' : 'var(--ls-t3)'} className="tabular-nums">
                      {c.texto}
                    </text>
                  </g>
                </g>
              )
            })}

          {/* Los carteles de cada país (el abierto no: ahí mandan sus almacenes) */}
          {conAlgo
            .filter((iso) => iso !== pais)
            .map((iso) => {
              const [x, y] = elevado(iso)
              const n = stock.get(iso) ?? 0
              const texto = entero(n)
              const codigo = codigoCorto(iso)
              const ancho = anchoCartel(iso)
              const altoEt = 26 * u
              const subir = 22 * u
              const sitio = carteles.get(iso)
              const cy = sitio?.cy ?? y - subir - altoEt / 2
              const movidas = !!sitio?.movidas
              // Sin stock (solo sale en un traslado): un punto, sin cartel (en EE. UU. eran una docena de «0» pisándose)
              if (n <= 0)
                return (
                  <g
                    key={iso}
                    opacity={enfocado(iso) ? 0.9 : 0.35}
                    className="cursor-pointer"
                    onMouseMove={mover('region', iso)}
                    onMouseLeave={salir}
                    onClick={pulsar(() => {
                      onRuta(null)
                      onAlmacen(null)
                      onPais(iso)
                    })}
                  >
                    <circle cx={x} cy={y} r={6 * u} fill="transparent" />
                    <circle cx={x} cy={y} r={2.6 * u} fill="var(--ls-sup)" stroke="var(--ls-t3)" strokeWidth={1 * u} />
                  </g>
                )
              const textoMovidas = `${entero(dentro[iso] ?? 0)} entre almacenes`
              const anchoMovidas = (textoMovidas.length * 5.6 + 12) * u
              return (
                <g
                  key={iso}
                  opacity={enfocado(iso) ? 1 : 0.4}
                  className="cursor-pointer transition-opacity duration-500"
                  onClick={pulsar(() => {
                    onRuta(null)
                    onAlmacen(null)
                    onPais(iso)
                  })}
                  onMouseEnter={() => setEncima(iso)}
                  onMouseMove={mover('region', iso)}
                  onMouseLeave={() => {
                    setEncima(null)
                    salir()
                  }}
                >
                  <line x1={x} y1={y} x2={x} y2={cy + altoEt / 2} stroke="var(--ls-t3)" strokeOpacity={0.6} strokeWidth={1 * u} />
                  <ellipse cx={x} cy={y} rx={4 * u} ry={1.6 * u} fill="#000" opacity={0.35} />
                  <circle cx={x} cy={y} r={2 * u} fill="var(--ls-t2)" />
                  <rect x={x - ancho / 2} y={cy - altoEt / 2} width={ancho} height={altoEt} rx={8 * u} fill="var(--ls-sup)" stroke={encima === iso ? 'var(--ls-t2)' : 'var(--ls-linea2)'} strokeWidth={0.9 * u} />
                  <text x={x - ancho / 2 + 9 * u} y={cy + 4.2 * u} fontSize={10.5 * u} fontWeight={600} fill="var(--ls-t3)" letterSpacing={0.6 * u}>
                    {codigo}
                  </text>
                  <text x={x + ancho / 2 - 9 * u} y={cy + 4.8 * u} textAnchor="end" fontSize={13.5 * u} fontWeight={700} fill={n > 0 ? 'var(--ls-t1)' : 'var(--ls-t4)'} className="tabular-nums">
                    {texto}
                  </text>
                  {movidas && (
                    <g transform={`translate(${x},${y + 14 * u})`}>
                      <rect x={-anchoMovidas / 2} y={-7.5 * u} width={anchoMovidas} height={15 * u} rx={7.5 * u} fill="#0b0e12" fillOpacity={0.7} />
                      <text textAnchor="middle" y={3.4 * u} fontSize={9.5 * u} fontWeight={600} fill="var(--ls-mod-remesas)" className="tabular-nums">
                        {textoMovidas}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
        </svg>
      </div>
    </div>
      {ficha && <FichaFlotante ficha={ficha} foto={foto} ancho={caja.current?.clientWidth ?? 0} />}
    </div>
  )
}

/** La ficha que sigue al ratón: de un país (stock, cuánto le dura, de camino, almacenes) o de una nave (stock, en traslado, sus productos) */
function FichaFlotante({ ficha, foto, ancho }: { ficha: Ficha; foto: FotoAlmacenes; ancho: number }) {
  const ANCHO = 236
  const x = ficha.x + 16 + ANCHO > ancho ? ficha.x - 16 - ANCHO : ficha.x + 16
  const y = Math.max(8, ficha.y - 12)
  const corto = (sku: string) => { const p = foto.productos.find((q) => q.sku === sku); return p?.corto || p?.nombre || sku }
  let contenido: React.ReactNode = null
  if (ficha.tipo === 'region') {
    const r = (MAPAS[foto.zona] ?? MAPAS.europa).regiones[ficha.clave]
    const p = foto.paises.find((q) => q.pais === ficha.clave)
    const vendidas = Object.values(foto.ventas30[ficha.clave] ?? {}).reduce((s, n) => s + n, 0)
    const d = diasDeStock(p?.unidades ?? 0, vendidas)
    const llega = foto.llegando.filter((e) => e.pais === ficha.clave && !e.parado).reduce((s, e) => s + e.pendientes, 0)
    const almacenes = foto.almacenes.filter((a) => a.pais === ficha.clave && a.unidades > 0).length
    contenido = (
      <>
        <p className="text-[13px] font-semibold text-[var(--ls-t1)]">{r?.nombre ?? ficha.clave}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
          <Dato titulo="Stock" valor={entero(p?.unidades ?? 0)} />
          <Dato titulo="Le dura" valor={d === null ? 'sin ventas' : d > 365 ? '+1 año' : d < 1 ? 'menos de 1 día' : `${d} ${d === 1 ? 'día' : 'días'}`} tono={d === null ? undefined : d < 14 ? 'var(--ls-e-rojo)' : d < 30 ? 'var(--ls-e-ambar)' : undefined} />
          <Dato titulo="De camino" valor={entero(llega)} />
          <Dato titulo="Almacenes" valor={entero(almacenes)} />
        </dl>
        <p className="mt-2 text-[10.5px] text-[var(--ls-t4)]">Pulsa para acercarte</p>
      </>
    )
  } else {
    const a = foto.almacenes.find((q) => q.centro === ficha.clave)
    const top = Object.entries(a?.porSku ?? {})
      .sort((m, n) => n[1] - m[1])
      .slice(0, 3)
    contenido = (
      <>
        <p className="font-mono text-[13px] font-semibold text-[var(--ls-t1)]">{ficha.clave}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
          <Dato titulo="Stock" valor={entero(a?.unidades ?? 0)} />
          <Dato titulo="En traslado" valor={entero(a?.enTraslado ?? 0)} tono={a?.enTraslado ? 'var(--ls-acc)' : undefined} />
        </dl>
        {top.length > 0 && (
          <ul className="mt-2 space-y-0.5 border-t border-[var(--ls-linea)] pt-2 text-[11.5px]">
            {top.map(([sku, n]) => (
              <li key={sku} className="flex justify-between gap-2">
                <span className="truncate text-[var(--ls-t2)]">{corto(sku)}</span>
                <span className="shrink-0 tabular-nums text-[var(--ls-t1)]">{entero(n)}</span>
              </li>
            ))}
          </ul>
        )}
      </>
    )
  }
  return (
    <div
      className="pointer-events-none absolute z-20 rounded-[12px] border border-[var(--ls-linea2)] px-3 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
      style={{ left: x, top: y, width: ANCHO, background: 'color-mix(in srgb, var(--ls-sup) 90%, transparent)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}
    >
      {contenido}
    </div>
  )
}

function Dato({ titulo, valor, tono }: { titulo: string; valor: string; tono?: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.07em] text-[var(--ls-t4)]">{titulo}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-[var(--ls-t1)]" style={tono ? { color: tono } : undefined}>
        {valor}
      </dd>
    </div>
  )
}

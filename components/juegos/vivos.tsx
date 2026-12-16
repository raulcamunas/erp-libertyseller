import type { CSSProperties } from 'react'
import type { Efecto } from '@/lib/juegos/coleccion'

/**
 * DORSOS Y TAPETES VIVOS (16 dic 2026): lo que se mueve encima de un dorso de carta o de un tapete. Capas sueltas que solo se desplazan, giran
 * o se encienden y apagan (transform y opacidad: lo hace la tarjeta gráfica, también en el móvil, sin repintar). Las animaciones son las `ev-*`
 * de globals.css; con «reducir movimiento» se quedan quietas.
 *
 * Lo que se repite (nieve, brasas, estrellas, lluvia) es un mosaico que se desplaza exactamente una baldosa y vuelve a empezar: no da saltos.
 * El que lo lleva pone `position: relative` y `overflow: hidden`.
 */

type Estilo = CSSProperties & Record<`--${string}`, string>

/** Una capa que se desliza una baldosa (dx, dy) y vuelve: el mosaico se alarga por el lado contrario para que nunca se vea el borde */
function desliza(baldosa: { w: number; h: number }, dx: number, dy: number, segundos: number, fondo: { imagen: string; opacidad?: number }): Estilo {
  return {
    top: dy > 0 ? -dy : 0,
    bottom: dy < 0 ? dy : 0,
    left: dx > 0 ? -dx : 0,
    right: dx < 0 ? dx : 0,
    backgroundImage: fondo.imagen,
    backgroundSize: `${baldosa.w}px ${baldosa.h}px`,
    opacity: fondo.opacidad,
    animation: `ev-desliza ${segundos}s linear infinite`,
    '--ev-dx': `${dx}px`,
    '--ev-dy': `${dy}px`,
  }
}

/** Puntos redondos (estrellas, copos, chispas) en una baldosa: [x %, y %, radio px] */
const puntos = (color: string, lista: readonly (readonly [number, number, number])[]) =>
  lista.map(([x, y, r]) => `radial-gradient(circle at ${x}% ${y}%, ${color} 0 ${r}px, transparent ${r + 0.9}px)`).join(', ')

/** Trazos alargados (viento, lluvia): [x %, y %, largo px, grueso px] */
const trazos = (color: string, lista: readonly (readonly [number, number, number, number])[]) =>
  lista.map(([x, y, l, g]) => `radial-gradient(${l}px ${g}px at ${x}% ${y}%, ${color}, transparent)`).join(', ')

/** Un rayo en zigzag (imagen) */
const RAYO = (color: string) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 48'><path d='M15 0 3 27h8L7 48 21 18h-8z' fill='${color}'/></svg>`)}")`

/** Un cuadrado muy grande, centrado, que gira (para que cubra a cualquier ángulo) */
const gira = (fondo: string, segundos: number, opacidad?: number): Estilo => ({
  left: '50%',
  top: '50%',
  width: '300%',
  aspectRatio: '1',
  background: fondo,
  opacity: opacidad,
  animation: `ev-gira ${segundos}s linear infinite`,
})

const ARCOIRIS = 'conic-gradient(from 0deg, #FF6EC4, #7873F5, #38BDF8, #4ADE80, #FACC15, #F97316, #FF6EC4)'

function enCarta(e: Efecto): Estilo[] {
  switch (e) {
    case 'brillo':
      return [{ inset: '-10% -60%', background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,.9) 50%, transparent 60%)', animation: 'ev-barrido 3.2s ease-in-out infinite' }]
    case 'escarcha':
      return [
        { inset: 0, backgroundImage: puntos('#FFFFFF', [[20, 30, 0.9], [70, 65, 0.7], [45, 85, 0.6]]), backgroundSize: '11px 14px', animation: 'ev-titila 2.4s ease-in-out infinite' },
        { inset: 0, backgroundImage: puntos('#E0F7FF', [[35, 20, 0.7], [80, 55, 0.9]]), backgroundSize: '15px 12px', animation: 'ev-titila 2.4s ease-in-out -1.2s infinite' },
        { inset: '-10% -60%', background: 'linear-gradient(105deg, transparent 42%, rgba(224,247,255,.75) 50%, transparent 58%)', animation: 'ev-barrido 4.5s ease-in-out -1s infinite' },
      ]
    case 'neon':
      return [{ inset: 0, boxShadow: 'inset 0 0 6px 1px #F0ABFC, inset 0 0 14px 3px rgba(34,211,238,.6)', animation: 'ev-late 1.4s ease-in-out infinite' }]
    case 'llamas':
      return [
        desliza({ w: 60, h: 34 }, 0, -34, 0.95, {
          imagen:
            'radial-gradient(26% 42% at 25% 72%, rgba(251,146,60,.85), transparent 70%), radial-gradient(20% 36% at 72% 58%, rgba(253,224,71,.75), transparent 70%), radial-gradient(16% 30% at 50% 92%, rgba(239,68,68,.75), transparent 70%)',
        }),
        { inset: 0, background: 'radial-gradient(90% 55% at 50% 100%, rgba(253,224,71,.7), transparent 70%)', animation: 'ev-parpadeo 1.2s ease-in-out infinite' },
      ]
    case 'rayos':
      return [
        {
          inset: 0,
          background: `${RAYO('%23FFFFFF')} 50% 45% / 46% 78% no-repeat, radial-gradient(circle at 50% 42%, rgba(191,219,254,.95), rgba(96,165,250,.4) 45%, transparent 75%)`,
          opacity: 0,
          animation: 'ev-relampago 3.4s linear infinite',
        },
      ]
    case 'estrellas':
      return [
        { inset: 0, backgroundImage: puntos('#FFFFFF', [[15, 20, 0.8], [65, 40, 0.6], [35, 75, 0.7], [85, 85, 0.5]]), backgroundSize: '16px 20px', animation: 'ev-titila 2.8s ease-in-out infinite' },
        { inset: 0, backgroundImage: puntos('#E9D5FF', [[50, 15, 0.9], [20, 60, 0.6], [80, 50, 0.7]]), backgroundSize: '21px 17px', animation: 'ev-titila 3.6s ease-in-out -1.7s infinite' },
      ]
    case 'arcoiris':
      return [gira(ARCOIRIS, 5), { inset: 0, background: 'repeating-linear-gradient(45deg, rgba(255,255,255,.18) 0 3px, transparent 3px 7px)' }]
    default:
      // Los de mesa en una carta (no hay ninguno, pero por si acaso): lo mismo en pequeño
      return enMesa(e)
  }
}

function enMesa(e: Efecto): Estilo[] {
  switch (e) {
    case 'viento':
      return [
        desliza({ w: 460, h: 170 }, -460, 0, 1.7, {
          imagen: trazos('rgba(255,255,255,.32)', [[12, 22, 80, 1.2], [48, 58, 120, 1], [80, 30, 60, 1.1], [30, 88, 100, 0.9], [68, 78, 70, 1]]),
        }),
        desliza({ w: 320, h: 130 }, -320, 0, 3.4, { imagen: trazos('rgba(255,255,255,.2)', [[20, 40, 60, 0.8], [62, 15, 90, 0.8], [85, 70, 50, 0.8]]) }),
        {
          inset: '-20%',
          background: 'radial-gradient(40% 30% at 30% 40%, rgba(255,255,255,.07), transparent), radial-gradient(35% 25% at 70% 65%, rgba(255,255,255,.06), transparent)',
          animation: 'ev-deriva 11s ease-in-out infinite',
        },
      ]
    case 'nieve':
      return [
        desliza({ w: 140, h: 160 }, 0, 160, 8, { imagen: puntos('rgba(255,255,255,.85)', [[12, 10, 2.2], [55, 35, 1.6], [85, 62, 2.4], [30, 80, 1.8], [70, 92, 1.4]]) }),
        desliza({ w: 95, h: 115 }, 18, 115, 12, { imagen: puntos('rgba(255,255,255,.55)', [[20, 25, 1.1], [65, 55, 0.9], [40, 85, 1.2]]) }),
        { inset: 0, background: 'linear-gradient(to top, rgba(255,255,255,.08), transparent 30%)' },
      ]
    case 'agua':
      return [
        {
          inset: '-25%',
          backgroundImage: 'radial-gradient(closest-side, rgba(255,255,255,.11), transparent), radial-gradient(closest-side, rgba(125,211,252,.10), transparent)',
          backgroundSize: '230px 160px, 170px 210px',
          backgroundPosition: '0 0, 90px 70px',
          animation: 'ev-deriva 13s ease-in-out infinite',
        },
        {
          inset: '-25%',
          backgroundImage: 'radial-gradient(circle, transparent 0 38px, rgba(255,255,255,.07) 40px, transparent 45px)',
          backgroundSize: '210px 190px',
          animation: 'ev-deriva2 17s ease-in-out infinite',
        },
        { inset: '0 -60%', background: 'linear-gradient(110deg, transparent 38%, rgba(255,255,255,.07) 47%, transparent 56%)', animation: 'ev-barrido 9s ease-in-out infinite' },
      ]
    case 'estrellas':
      return [
        { inset: 0, backgroundImage: puntos('#FFFFFF', [[10, 15, 1.2], [45, 35, 0.9], [80, 20, 1.1], [25, 70, 0.8], [65, 85, 1.2], [90, 60, 0.9]]), backgroundSize: '180px 150px', animation: 'ev-titila 3.2s ease-in-out infinite' },
        { inset: 0, backgroundImage: puntos('#C7D2FE', [[30, 10, 0.8], [70, 45, 1], [15, 55, 0.7], [55, 80, 0.9]]), backgroundSize: '240px 200px', animation: 'ev-titila 4.6s ease-in-out -2.1s infinite' },
        // Las que más brillan, con su halo (un degradado, sin filtros)
        {
          inset: 0,
          backgroundImage: 'radial-gradient(circle at 22% 30%, #FFFFFF 0 1.6px, rgba(255,255,255,.3) 2.4px, transparent 5px), radial-gradient(circle at 78% 72%, #FFFFFF 0 1.4px, rgba(199,210,254,.3) 2.2px, transparent 4.5px)',
          backgroundSize: '420px 330px',
          animation: 'ev-late 5s ease-in-out infinite',
        },
        // Una estrella fugaz de vez en cuando
        // (apagada mientras espera a salir: sin la opacidad 0 se vería quieta)
        {
          inset: 0,
          background: 'linear-gradient(150deg, transparent 49.6%, rgba(255,255,255,.85) 50%, transparent 50.4%) 78% 8% / 160px 90px no-repeat',
          opacity: 0,
          animation: 'ev-fugaz 9s ease-in 2s infinite',
        },
      ]
    case 'arcoiris':
      return [
        gira('conic-gradient(from 0deg, #7C3AED, #DB2777, #F97316, #FACC15, #10B981, #0EA5E9, #7C3AED)', 40, 0.4),
        { inset: 0, background: 'radial-gradient(120% 90% at 50% 40%, transparent 25%, rgba(6,5,16,.78) 100%)' },
      ]
    case 'brasas':
      return [
        { inset: 0, background: 'radial-gradient(80% 45% at 50% 100%, rgba(249,115,22,.45), transparent 75%)', animation: 'ev-parpadeo 2.6s ease-in-out infinite' },
        desliza({ w: 120, h: 140 }, 0, -140, 6.5, { imagen: puntos('rgba(253,186,116,.9)', [[15, 20, 1.8], [60, 45, 1.3], [85, 80, 2], [35, 90, 1.4]]) }),
        desliza({ w: 80, h: 95 }, -12, -95, 3.6, { imagen: puntos('rgba(253,224,71,.85)', [[30, 30, 1], [75, 70, 1.2]]), opacidad: 0.8 }),
      ]
    case 'tormenta':
      return [
        desliza({ w: 70, h: 90 }, -14, 90, 0.55, { imagen: trazos('rgba(200,215,255,.34)', [[20, 20, 1, 10], [65, 55, 1, 12], [40, 85, 1, 9]]) }),
        desliza({ w: 50, h: 70 }, -10, 70, 0.8, { imagen: trazos('rgba(200,215,255,.2)', [[35, 30, 0.8, 8], [80, 75, 0.8, 9]]) }),
        { inset: 0, background: `${RAYO('%23E0E7FF')} 22% 6% / 70px 230px no-repeat, rgba(224,231,255,.2)`, opacity: 0, animation: 'ev-relampago 7s linear 1s infinite' },
      ]
    default:
      return enCarta(e)
  }
}

/** Lo que se mueve: `en` dice si es un dorso (pequeño) o una mesa (grande) */
export function EfectoVivo({ efecto, en = 'mesa' }: { efecto?: Efecto; en?: 'carta' | 'mesa' }) {
  if (!efecto) return null
  const capas = en === 'carta' ? enCarta(efecto) : enMesa(efecto)
  return (
    <>
      {capas.map((st, i) => (
        <div key={i} aria-hidden className="ev pointer-events-none absolute" style={st} />
      ))}
    </>
  )
}

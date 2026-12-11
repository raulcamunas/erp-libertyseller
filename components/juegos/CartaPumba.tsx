'use client'

import type { CSSProperties } from 'react'
import { nombreDeCarta, type Carta, type Color } from '@/lib/juegos/pumba'

/**
 * LAS CARTAS DEL PUMBA, dibujadas aquí (baraja propia, 12 dic 2026). Cada color lleva además su FORMA (rojo círculo, azul rombo, verde triángulo,
 * amarillo estrella) para distinguirlas de un vistazo aunque se confundan los colores; el número grande en el centro con una sombra dura del mismo
 * color, y en las esquinas el número y la forma. Las especiales llevan su dibujo: «+2», Salta (un círculo tachado), Vuelta (dos flechas), y las
 * comodín van en negro con la rueda de los cuatro colores.
 *
 * Nada se anima aquí dentro ni lleva filtros: es una caja con degradados (lo pinta rápido cualquier móvil). El dorso es el de la colección (Naipe).
 */

export const TONOS: Record<Color, { base: string; claro: string; oscuro: string; nombre: string }> = {
  rojo: { base: '#E5383B', claro: '#FF6F61', oscuro: '#A3161F', nombre: 'Rojo' },
  azul: { base: '#2D6FE3', claro: '#5FA0FF', oscuro: '#1A43A0', nombre: 'Azul' },
  verde: { base: '#18A35E', claro: '#4FD58E', oscuro: '#0E6E3E', nombre: 'Verde' },
  amarillo: { base: '#F2B300', claro: '#FFD84A', oscuro: '#A87700', nombre: 'Amarillo' },
}

/** La forma de cada color, en una caja de 24 × 24 */
export function FormaDeColor({ color, tam, relleno = 'currentColor', style }: { color: Color; tam: number; relleno?: string; style?: CSSProperties }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" style={{ display: 'block', ...style }} aria-hidden>
      {color === 'rojo' && <circle cx="12" cy="12" r="9.5" fill={relleno} />}
      {color === 'azul' && <path d="M12 1.5 22.5 12 12 22.5 1.5 12Z" fill={relleno} />}
      {color === 'verde' && <path d="M12 2.5 22.8 21H1.2Z" fill={relleno} strokeLinejoin="round" />}
      {color === 'amarillo' && <path d="m12 1.2 3.2 6.9 7.5.9-5.6 5.1 1.5 7.4L12 17.8l-6.6 3.7 1.5-7.4L1.3 9l7.5-.9Z" fill={relleno} />}
    </svg>
  )
}

/** La rueda de los cuatro colores (los comodines) */
function Rueda({ tam, borde }: { tam: number; borde: number }) {
  return (
    <div
      style={{
        width: tam,
        height: tam,
        borderRadius: 999,
        background: `conic-gradient(${TONOS.rojo.base} 0 25%, ${TONOS.azul.base} 0 50%, ${TONOS.verde.base} 0 75%, ${TONOS.amarillo.base} 0)`,
        boxShadow: `0 0 0 ${borde}px #fff, 0 ${borde}px ${borde * 3}px rgba(0,0,0,.5)`,
      }}
    />
  )
}

/** El dibujo de las especiales (Salta y Vuelta), en blanco */
function Icono({ valor, tam, grosor = 2.6 }: { valor: 'salta' | 'vuelta'; tam: number; grosor?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block' }} aria-hidden>
      {valor === 'salta' ? (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M6 18 18 6" />
        </>
      ) : (
        <>
          <path d="M4 9.5a8 8 0 0 1 14.2-3.6" />
          <path d="M18.6 2.6v3.8h-3.8" />
          <path d="M20 14.5a8 8 0 0 1-14.2 3.6" />
          <path d="M5.4 21.4v-3.8h3.8" />
        </>
      )}
    </svg>
  )
}

/** Lo que va en la esquina: el número, «+2», «+4» o el dibujo */
function Esquina({ carta, tam }: { carta: Carta; tam: number }) {
  if (typeof carta.valor === 'number') return <span style={{ fontSize: tam, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.04em' }}>{carta.valor}</span>
  if (carta.valor === 'mas2' || carta.valor === 'mas4')
    return <span style={{ fontSize: tam * 0.86, fontWeight: 900, lineHeight: 1, letterSpacing: '-0.06em' }}>{carta.valor === 'mas2' ? '+2' : '+4'}</span>
  if (carta.valor === 'color') return <Rueda tam={tam * 0.78} borde={Math.max(1, tam * 0.08)} />
  return <Icono valor={carta.valor} tam={tam * 0.95} grosor={3} />
}

export interface PropsCartaPumba {
  carta: Carta
  ancho: number
  /** Un aro de luz alrededor (la que se puede echar, la robada…) */
  luz?: string
  /** Oscurecida: en tu turno, las que no se pueden echar */
  apagada?: boolean
  /** En un comodín ya echado, el color que se pidió (un borde de ese color) */
  pedido?: Color | null
  style?: CSSProperties
  className?: string
}

export function CartaPumba({ carta, ancho, luz, apagada, pedido, style, className }: PropsCartaPumba) {
  const alto = Math.round(ancho * 1.5)
  const radio = Math.max(5, Math.round(ancho * 0.1))
  const marco = Math.max(2, Math.round(ancho * 0.055))
  const t = carta.color ? TONOS[carta.color] : null
  const oscuro = t ? t.oscuro : '#09080D'
  const sombra = `0 1px 2px rgba(0,0,0,.35), 0 ${Math.round(ancho * 0.08)}px ${Math.round(ancho * 0.22)}px -${Math.round(ancho * 0.06)}px rgba(0,0,0,.55)${
    luz ? `, 0 0 0 2px ${luz}, 0 0 ${Math.round(ancho * 0.3)}px ${luz}` : ''
  }`
  const esquina = Math.max(9, Math.round(ancho * 0.2))
  const conEsquinas = ancho >= 34
  const grande = Math.round(ancho * (typeof carta.valor === 'number' ? 0.66 : 0.5))
  const dura = `0 ${Math.max(1, Math.round(ancho * 0.035))}px 0 ${oscuro}`

  let centro: JSX.Element
  if (typeof carta.valor === 'number')
    centro = (
      <span
        style={{
          fontSize: grande,
          fontWeight: 900,
          lineHeight: 1,
          letterSpacing: '-0.05em',
          textShadow: dura,
          textDecoration: carta.valor === 6 || carta.valor === 9 ? 'underline' : undefined,
          textDecorationThickness: Math.max(2, Math.round(ancho * 0.04)),
          textUnderlineOffset: Math.round(ancho * 0.05),
        }}
      >
        {carta.valor}
      </span>
    )
  else if (carta.valor === 'mas2')
    centro = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
        <span style={{ fontSize: grande, fontWeight: 900, letterSpacing: '-0.06em', textShadow: dura }}>+2</span>
        {ancho >= 64 && <span style={{ marginTop: ancho * 0.03, fontSize: Math.round(ancho * 0.1), fontWeight: 800, letterSpacing: '0.12em', opacity: 0.95 }}>CHÚPATE</span>}
      </div>
    )
  else if (carta.valor === 'salta' || carta.valor === 'vuelta')
    centro = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {/* La sombra dura, sin filtros: el mismo dibujo en oscuro, un poco más abajo */}
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', top: Math.max(1, Math.round(ancho * 0.035)), color: oscuro }}>
            <Icono valor={carta.valor} tam={Math.round(ancho * 0.56)} />
          </div>
          <div style={{ position: 'relative' }}>
            <Icono valor={carta.valor} tam={Math.round(ancho * 0.56)} />
          </div>
        </div>
        {ancho >= 64 && <span style={{ marginTop: ancho * 0.04, fontSize: Math.round(ancho * 0.1), fontWeight: 800, letterSpacing: '0.12em' }}>{carta.valor === 'salta' ? 'SALTA' : 'VUELTA'}</span>}
      </div>
    )
  else if (carta.valor === 'color')
    centro = (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Rueda tam={Math.round(ancho * 0.56)} borde={Math.max(2, Math.round(ancho * 0.035))} />
        {ancho >= 64 && <span style={{ marginTop: ancho * 0.08, fontSize: Math.round(ancho * 0.1), fontWeight: 800, letterSpacing: '0.12em' }}>COLOR</span>}
      </div>
    )
  else
    centro = (
      <div style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
        <Rueda tam={Math.round(ancho * 0.6)} borde={Math.max(2, Math.round(ancho * 0.035))} />
        <span style={{ position: 'absolute', fontSize: Math.round(ancho * 0.36), fontWeight: 900, letterSpacing: '-0.06em', textShadow: '0 2px 0 #000, 0 0 8px rgba(0,0,0,.6)' }}>+4</span>
      </div>
    )

  return (
    <div
      role="img"
      aria-label={nombreDeCarta(carta)}
      className={className}
      style={{
        position: 'relative',
        width: ancho,
        height: alto,
        borderRadius: radio,
        background: '#FFFBF4',
        boxShadow: sombra,
        flexShrink: 0,
        color: '#fff',
        userSelect: 'none',
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: marco,
          borderRadius: Math.max(3, radio - marco * 0.6),
          overflow: 'hidden',
          background: t
            ? `repeating-linear-gradient(135deg, rgba(255,255,255,.08) 0 ${Math.max(3, ancho * 0.06)}px, transparent 0 ${Math.max(6, ancho * 0.12)}px), linear-gradient(165deg, ${t.claro} 0%, ${t.base} 48%, ${t.oscuro} 100%)`
            : `radial-gradient(circle at 50% 42%, #34303F 0%, #14121B 70%)`,
          boxShadow: pedido ? `inset 0 0 0 ${Math.max(2, Math.round(ancho * 0.05))}px ${TONOS[pedido].base}` : undefined,
        }}
      >
        {/* La forma del color, grande y suave detrás */}
        {carta.color && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', opacity: 0.2 }}>
            <FormaDeColor color={carta.color} tam={Math.round(ancho * 0.92)} relleno="#fff" />
          </div>
        )}
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{centro}</div>
        {conEsquinas && (
          <>
            <div style={{ position: 'absolute', left: ancho * 0.06, top: ancho * 0.05, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: ancho * 0.02, textShadow: dura }}>
              <Esquina carta={carta} tam={esquina} />
              {carta.color && ancho >= 48 && <FormaDeColor color={carta.color} tam={Math.round(esquina * 0.55)} relleno="#fff" />}
            </div>
            <div
              style={{
                position: 'absolute',
                right: ancho * 0.06,
                bottom: ancho * 0.05,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: ancho * 0.02,
                transform: 'rotate(180deg)',
                textShadow: dura,
              }}
            >
              <Esquina carta={carta} tam={esquina} />
              {carta.color && ancho >= 48 && <FormaDeColor color={carta.color} tam={Math.round(esquina * 0.55)} relleno="#fff" />}
            </div>
          </>
        )}
      </div>
      {apagada && <div style={{ position: 'absolute', inset: 0, borderRadius: radio, background: 'rgba(12,10,16,.42)' }} />}
    </div>
  )
}

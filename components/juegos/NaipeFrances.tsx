import type { CSSProperties } from 'react'
import { letraDeRango, type CartaF, type PaloF } from '@/lib/juegos/poker'

/**
 * Una carta de la baraja francesa, dibujada aquí (sin imágenes): índice en las esquinas y un palo grande en el centro; las figuras, con su marco.
 * El dorso es el mismo que el de la baraja española de la Brisca. Alto = 1,4 × ancho.
 */

const ROJO = '#C8262E'
const NEGRO = '#1C1C22'
export const colorDePalo = (p: PaloF) => (p === 'corazones' || p === 'diamantes' ? ROJO : NEGRO)

export function PaloFrances({ palo, tamano, color }: { palo: PaloF; tamano: number; color?: string }) {
  const c = color ?? colorDePalo(palo)
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24" aria-hidden style={{ display: 'block' }}>
      {palo === 'corazones' && <path fill={c} d="M12 21.2C11.6 20.9 2.5 14.6 2.5 8.6 2.5 5.5 4.9 3.2 7.8 3.2c1.8 0 3.3.9 4.2 2.3.9-1.4 2.4-2.3 4.2-2.3 2.9 0 5.3 2.3 5.3 5.4 0 6-9.1 12.3-9.5 12.6z" />}
      {palo === 'diamantes' && <path fill={c} d="M12 1.8 20.4 12 12 22.2 3.6 12z" />}
      {palo === 'picas' && (
        <path
          fill={c}
          d="M12 2.2C11.6 2.6 3.2 9.2 3.2 14.1c0 2.7 2.1 4.6 4.6 4.6 1.4 0 2.6-.6 3.3-1.6-.3 1.9-1.1 3.3-2.6 4.4h7c-1.5-1.1-2.3-2.5-2.6-4.4.7 1 1.9 1.6 3.3 1.6 2.5 0 4.6-1.9 4.6-4.6C20.8 9.2 12.4 2.6 12 2.2z"
        />
      )}
      {palo === 'treboles' && (
        <g fill={c}>
          <circle cx="12" cy="7" r="4.3" />
          <circle cx="6.9" cy="13.4" r="4.3" />
          <circle cx="17.1" cy="13.4" r="4.3" />
          <circle cx="12" cy="12" r="2.6" />
          <path d="M10.7 12.6h2.6c0 3.7.8 6 3 8.3H7.7c2.2-2.3 3-4.6 3-8.3z" />
        </g>
      )}
    </svg>
  )
}

const FIGURA: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K' }

export function NaipeFrances({ carta, ancho, bocaAbajo, luz, apagada, style }: { carta?: CartaF; ancho: number; bocaAbajo?: boolean; luz?: string; apagada?: boolean; style?: CSSProperties }) {
  const alto = Math.round(ancho * 1.4)
  const radio = Math.max(5, Math.round(ancho * 0.09))
  const marco: CSSProperties = {
    width: ancho,
    height: alto,
    borderRadius: radio,
    position: 'relative',
    flexShrink: 0,
    boxShadow: `${luz ? `0 0 0 2px ${luz}, 0 0 18px ${luz}, ` : ''}0 1px 0 rgba(255,255,255,.4) inset, 0 6px 14px rgba(0,0,0,.35)`,
    opacity: apagada ? 0.45 : 1,
    transition: 'opacity .2s, box-shadow .2s',
    ...style,
  }
  if (bocaAbajo || !carta) {
    return (
      <div style={{ ...marco, background: '#F4EFE6', padding: Math.max(3, ancho * 0.06) }}>
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: radio * 0.6,
            border: '1.5px solid #F26212',
            background: 'repeating-linear-gradient(45deg, #1B2A4A 0 4px, #22365E 4px 8px)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <div
            style={{
              width: ancho * 0.34,
              height: ancho * 0.34,
              transform: 'rotate(45deg)',
              border: '1.5px solid #F26212',
              background: 'radial-gradient(circle, rgba(242,98,18,.55), rgba(242,98,18,0) 70%)',
            }}
          />
        </div>
      </div>
    )
  }
  const color = colorDePalo(carta.palo)
  const letra = letraDeRango(carta.r)
  const indice = Math.round(ancho * 0.24)
  const figura = FIGURA[carta.r]
  const esquina = (abajo: boolean) => (
    <div
      style={{
        position: 'absolute',
        [abajo ? 'right' : 'left']: ancho * 0.07,
        [abajo ? 'bottom' : 'top']: ancho * 0.05,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        lineHeight: 1,
        transform: abajo ? 'rotate(180deg)' : undefined,
        color,
      }}
    >
      <span style={{ fontSize: indice, fontWeight: 800, letterSpacing: carta.r === 10 ? -1.5 : 0, fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>{letra}</span>
      <PaloFrances palo={carta.palo} tamano={Math.round(indice * 0.72)} />
    </div>
  )
  return (
    <div style={{ ...marco, background: 'linear-gradient(160deg, #FFFDF8 0%, #F6F0E4 100%)', border: '1px solid rgba(0,0,0,.12)' }}>
      {esquina(false)}
      {esquina(true)}
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
        {figura ? (
          <div
            style={{
              width: ancho * 0.56,
              height: alto * 0.56,
              borderRadius: radio * 0.7,
              border: `1.5px solid ${color}`,
              background: color === ROJO ? 'linear-gradient(180deg, rgba(200,38,46,.10), rgba(200,38,46,.03))' : 'linear-gradient(180deg, rgba(28,28,34,.10), rgba(28,28,34,.03))',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: ancho * 0.03,
              color,
            }}
          >
            <span style={{ fontSize: ancho * 0.3, fontWeight: 800, lineHeight: 1, fontFamily: 'Georgia, "Times New Roman", serif' }}>{figura}</span>
            <PaloFrances palo={carta.palo} tamano={Math.round(ancho * 0.2)} />
          </div>
        ) : (
          <PaloFrances palo={carta.palo} tamano={Math.round(ancho * (carta.r === 14 ? 0.5 : 0.38))} />
        )}
      </div>
    </div>
  )
}

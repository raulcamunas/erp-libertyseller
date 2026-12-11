import type { CSSProperties } from 'react'
import type { Carta, Palo } from '@/lib/juegos/brisca'

/**
 * UN NAIPE DE LA BRISCA, dibujado aquí (baraja propia: no copia ninguna edición). Del 1 al 7, los palos repartidos por la carta; sota, caballo y rey, un
 * marco con el palo grande y el nombre. Boca abajo, el dorso de la casa.
 */

const TINTA: Record<Palo, string> = { oros: '#9A6A06', copas: '#9B2C22', espadas: '#2C4F86', bastos: '#2F6B22' }
const FIGURA: Record<number, string> = { 10: 'Sota', 11: 'Caballo', 12: 'Rey' }

export function SimboloDePalo({ palo, tamano }: { palo: Palo; tamano: number }) {
  const comun = { width: tamano, height: tamano, viewBox: '0 0 24 24', 'aria-hidden': true } as const
  if (palo === 'oros')
    return (
      <svg {...comun}>
        <circle cx="12" cy="12" r="9.6" fill="#E8B429" stroke="#9A6A06" strokeWidth="1.2" />
        <circle cx="12" cy="12" r="6.2" fill="#F4CF5D" stroke="#9A6A06" strokeWidth="0.9" />
        <circle cx="12" cy="12" r="2.3" fill="#9A6A06" />
      </svg>
    )
  if (palo === 'copas')
    return (
      <svg {...comun}>
        <path d="M5 3.4h14c0 5.5-3.1 8.7-7 8.7S5 8.9 5 3.4z" fill="#D2463A" stroke="#7E1F17" strokeWidth="1" />
        <path d="M6.2 5.4h11.6" stroke="#F6C9A8" strokeWidth="1" strokeLinecap="round" opacity="0.75" />
        <rect x="10.8" y="11.9" width="2.4" height="5.4" fill="#B8352B" stroke="#7E1F17" strokeWidth="0.6" />
        <path d="M6.8 21c.4-2.4 2.6-3.8 5.2-3.8s4.8 1.4 5.2 3.8z" fill="#D2463A" stroke="#7E1F17" strokeWidth="1" />
      </svg>
    )
  if (palo === 'espadas')
    return (
      <svg {...comun}>
        <path d="M12 1.4l2 2.7v11.3h-4V4.1z" fill="#DCE5F2" stroke="#2C4F86" strokeWidth="1" />
        <path d="M12 4.2v10.6" stroke="#2C4F86" strokeWidth="0.7" opacity="0.55" />
        <rect x="6.4" y="15.3" width="11.2" height="2.3" rx="1.15" fill="#3B6CB5" stroke="#23406E" strokeWidth="0.8" />
        <rect x="10.9" y="17.5" width="2.2" height="3.3" fill="#6B4423" />
        <circle cx="12" cy="21.6" r="1.5" fill="#3B6CB5" stroke="#23406E" strokeWidth="0.8" />
      </svg>
    )
  return (
    <svg {...comun}>
      <path d="M9.1 3.3c1.7-1.5 4.8-1.3 5.8.6l-1.3 16.5c-.1 1.4-2.8 1.4-2.9 0z" fill="#5B9A42" stroke="#24521A" strokeWidth="1" />
      <circle cx="10.7" cy="7.6" r="1.1" fill="#2F6B22" />
      <circle cx="13.5" cy="11.2" r="1" fill="#2F6B22" />
      <circle cx="11.3" cy="15" r="0.9" fill="#2F6B22" />
      <path d="M14.7 6.3c1.9-.7 3.2-.1 3.8 1.1-1.7.7-3 .3-3.8-1.1z" fill="#8BCB66" stroke="#24521A" strokeWidth="0.6" />
    </svg>
  )
}

/** Dónde va cada palo, en % del hueco central, para las cartas del 2 al 7 */
const PEPITAS: Record<number, Array<[number, number]>> = {
  2: [
    [50, 14],
    [50, 86],
  ],
  3: [
    [50, 14],
    [50, 50],
    [50, 86],
  ],
  4: [
    [28, 16],
    [72, 16],
    [28, 84],
    [72, 84],
  ],
  5: [
    [28, 16],
    [72, 16],
    [50, 50],
    [28, 84],
    [72, 84],
  ],
  6: [
    [28, 14],
    [72, 14],
    [28, 50],
    [72, 50],
    [28, 86],
    [72, 86],
  ],
  7: [
    [28, 12],
    [72, 12],
    [50, 32],
    [28, 54],
    [72, 54],
    [28, 88],
    [72, 88],
  ],
}

export interface PropsNaipe {
  carta?: Carta | null
  /** Ancho en px; el alto es 1,5 veces */
  ancho: number
  bocaAbajo?: boolean
  /** Un aro de luz (la carta que gana la baza, la que se puede cambiar…) */
  luz?: string
  style?: CSSProperties
  className?: string
}

export function Naipe({ carta, ancho, bocaAbajo, luz, style, className }: PropsNaipe) {
  const alto = Math.round(ancho * 1.5)
  const radio = Math.max(5, Math.round(ancho * 0.1))
  const sombra = `0 1px 2px rgba(0,0,0,.35), 0 ${Math.round(ancho * 0.08)}px ${Math.round(ancho * 0.22)}px -${Math.round(ancho * 0.06)}px rgba(0,0,0,.55)${luz ? `, 0 0 0 2px ${luz}, 0 0 ${Math.round(ancho * 0.3)}px ${luz}` : ''}`
  if (bocaAbajo || !carta) {
    return (
      <div
        className={className}
        style={{
          width: ancho,
          height: alto,
          borderRadius: radio,
          padding: Math.max(3, Math.round(ancho * 0.06)),
          background: '#F6EFE0',
          boxShadow: sombra,
          flex: '0 0 auto',
          ...style,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: radio - 2,
            border: '1.5px solid #F26212',
            background: 'repeating-linear-gradient(45deg, #1B2744 0 5px, #16203A 5px 10px)',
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
              background: 'radial-gradient(circle, rgba(242,98,18,.45), transparent 70%)',
            }}
          />
        </div>
      </div>
    )
  }
  const tinta = TINTA[carta.palo]
  const esquina = Math.max(10, Math.round(ancho * 0.19))
  const figura = FIGURA[carta.n]
  const pepita = Math.round(ancho * (ancho < 60 ? 0.24 : 0.2))
  return (
    <div
      className={className}
      aria-label={`${figura ?? (carta.n === 1 ? 'As' : carta.n)} de ${carta.palo}`}
      style={{
        position: 'relative',
        width: ancho,
        height: alto,
        borderRadius: radio,
        background: 'linear-gradient(160deg, #FFFBF2 0%, #F4EBD7 100%)',
        border: '1px solid rgba(60,40,10,.22)',
        boxShadow: sombra,
        flex: '0 0 auto',
        color: tinta,
        fontFamily: 'var(--font-sora, inherit)',
        ...style,
      }}
    >
      {/* Las dos esquinas */}
      <div style={{ position: 'absolute', left: ancho * 0.07, top: ancho * 0.05, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
        <span style={{ fontSize: esquina, fontWeight: 800, letterSpacing: '-0.04em' }}>{carta.n}</span>
        {ancho >= 56 && <SimboloDePalo palo={carta.palo} tamano={Math.round(esquina * 0.85)} />}
      </div>
      <div style={{ position: 'absolute', right: ancho * 0.07, bottom: ancho * 0.05, display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1, transform: 'rotate(180deg)' }}>
        <span style={{ fontSize: esquina, fontWeight: 800, letterSpacing: '-0.04em' }}>{carta.n}</span>
        {ancho >= 56 && <SimboloDePalo palo={carta.palo} tamano={Math.round(esquina * 0.85)} />}
      </div>
      {/* El centro */}
      <div style={figura ? { position: 'absolute', left: '10%', right: '10%', top: '27%', bottom: '27%' } : { position: 'absolute', left: '27%', right: '27%', top: '13%', bottom: '13%' }}>
        {carta.n === 1 ? (
          <div style={{ position: 'absolute', inset: '0 -40%', display: 'grid', placeItems: 'center' }}>
            <div style={{ display: 'grid', placeItems: 'center', width: ancho * 0.56, height: ancho * 0.56, borderRadius: 999, background: `radial-gradient(circle, ${tinta}22, transparent 70%)` }}>
              <SimboloDePalo palo={carta.palo} tamano={Math.round(ancho * 0.48)} />
            </div>
          </div>
        ) : figura ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: radio - 1,
              border: `1.5px solid ${tinta}`,
              background: `linear-gradient(180deg, ${tinta}14, ${tinta}30)`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: ancho * 0.025,
            }}
          >
            {carta.n === 12 && (
              <svg width={ancho * 0.26} height={ancho * 0.14} viewBox="0 0 26 14" aria-hidden>
                <path d="M2 12l2-9 5 5 4-7 4 7 5-5 2 9z" fill="#E8B429" stroke="#9A6A06" strokeWidth="1" strokeLinejoin="round" />
              </svg>
            )}
            {carta.n === 11 && (
              <svg width={ancho * 0.24} height={ancho * 0.16} viewBox="0 0 24 16" aria-hidden>
                <path d="M4 15c0-5 2-8 5-10l1-4 2 3c4 0 8 3 8 8h-4l-2-3-1 6z" fill={tinta} opacity="0.85" />
              </svg>
            )}
            {carta.n === 10 && (
              <svg width={ancho * 0.18} height={ancho * 0.16} viewBox="0 0 18 16" aria-hidden>
                <circle cx="9" cy="5" r="4" fill={tinta} opacity="0.85" />
                <path d="M2 16c0-4 3-6 7-6s7 2 7 6z" fill={tinta} opacity="0.85" />
              </svg>
            )}
            <SimboloDePalo palo={carta.palo} tamano={Math.round(ancho * 0.26)} />
            {ancho >= 56 && <span style={{ fontSize: Math.max(8, Math.round(ancho * 0.11)), fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{figura}</span>}
          </div>
        ) : (
          (PEPITAS[carta.n] ?? []).map(([x, y], i) => (
            <div key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', lineHeight: 0 }}>
              <SimboloDePalo palo={carta.palo} tamano={pepita} />
            </div>
          ))
        )}
      </div>
    </div>
  )
}

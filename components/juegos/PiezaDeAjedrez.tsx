/**
 * Las piezas de ajedrez, dibujadas aquí en SVG (sin fuentes ni imágenes, para que se vean igual en cualquier ordenador). `p` como en FEN:
 * mayúscula blanca, minúscula negra (K rey, Q dama, R torre, B alfil, N caballo, P peón).
 */
const CUERPO: Record<string, string> = {
  P: 'M22.5 9a4.6 4.6 0 0 0-3.7 7.3 6.4 6.4 0 0 0-2.9 5.3c0 2 .9 3.7 2.3 4.9C15.3 28.2 13 32 13 36.5h19c0-4.5-2.3-8.3-5.2-10 1.4-1.2 2.3-2.9 2.3-4.9a6.4 6.4 0 0 0-2.9-5.3A4.6 4.6 0 0 0 22.5 9z',
  R: 'M13 9h4.2v3h3.4V9h3.8v3h3.4V9H32v6.2l-2.6 2.3v11.8L32 33H13l2.6-3.7V17.5L13 15.2z',
  B: 'M22.5 8.3c-4.6 3.4-7.3 7.4-7.3 11 0 3.1 2.4 5.5 4.6 6.3-1.4 1.3-2.9 3.6-3.9 6.9h13.2c-1-3.3-2.5-5.6-3.9-6.9 2.2-.8 4.6-3.2 4.6-6.3 0-3.6-2.7-7.6-7.3-11z',
  N: 'M15.5 33.5c.3-4.7 2.2-7.3 5.4-9.4l-3.8.9c-1.6.4-3.3-.6-3.8-2.2-.3-1-.1-2 .6-2.8l5.2-6.4c.6-.8 1-1.6 1.2-2.6l.5-2.8 2.2 2.5c5.7.3 10.4 4.9 10.6 11.6.2 4.7-1 8.5-2.6 11.2z',
  Q: 'M14.5 30.5 11.3 15.3l5.9 6.9.6-10 2.4 8.3 2.3-10.5 2.3 10.5 2.4-8.3.6 10 5.9-6.9-3.2 15.2z',
  K: 'M14.6 30.6c-2.6-3.8-3.8-8.3-1.4-11.1 2.3-2.6 6-1.7 9.3 1.4 3.3-3.1 7-4 9.3-1.4 2.4 2.8 1.2 7.3-1.4 11.1z',
}
const BASE = 'M11.5 36.5c0-1.4 1.1-2.5 2.5-2.5h17c1.4 0 2.5 1.1 2.5 2.5v1.5a1 1 0 0 1-1 1h-20a1 1 0 0 1-1-1z'
const CUELLO: Record<string, string> = {
  Q: 'M14.5 30.5h16l1.3 3.5H13.2z',
  K: 'M14.6 30.6h15.8l1.4 3.4H13.2z',
  R: '',
  B: '',
  N: '',
  P: '',
}

export function PiezaDeAjedrez({ p, tam }: { p: string; tam: number }) {
  const blanca = p === p.toUpperCase()
  const T = p.toUpperCase()
  const relleno = blanca ? '#FBF8F1' : '#2A2522'
  const trazo = blanca ? '#2B2B2B' : '#0B0908'
  const detalle = blanca ? '#2B2B2B' : '#E9E2D4'
  // La silueta, dos veces: debajo, oscura y algo desplazada, hace de sombra (sin `filter`, que en el móvil se repinta caro al arrastrar)
  const silueta = (fill: string, stroke: string, ancho: number) => (
    <g fill={fill} stroke={stroke} strokeWidth={ancho} strokeLinejoin="round">
      <path d={BASE} />
      {CUELLO[T] && <path d={CUELLO[T]} />}
      <path d={CUERPO[T]} />
      {T === 'Q' &&
        [
          [11.3, 15.3],
          [17.8, 12.2],
          [22.5, 10],
          [27.2, 12.2],
          [33.7, 15.3],
        ].map(([x, y]) => <circle key={x} cx={x} cy={y - 1.3} r={2} />)}
      {T === 'K' && <path d="M21.3 4.5h2.4v2.8h2.8v2.4h-2.8v6h-2.4v-6h-2.8V7.3h2.8z" />}
      {T === 'B' && <circle cx={22.5} cy={6.6} r={1.9} />}
    </g>
  )
  return (
    <svg width={tam} height={tam} viewBox="0 0 45 45" aria-label={p} style={{ display: 'block', overflow: 'visible' }}>
      <g transform="translate(0 1.4)" opacity={0.28}>
        {silueta('#000', '#000', 2.8)}
      </g>
      {silueta(relleno, trazo, 1.5)}
      {T === 'B' && <path d="M24.2 14.2l-3.6 4.4" stroke={detalle} strokeWidth={1.4} strokeLinecap="round" />}
      {T === 'B' && <path d="M17.3 27.6h10.4" stroke={detalle} strokeWidth={1.2} />}
      {T === 'N' && <circle cx={20.4} cy={15.6} r={1.15} fill={detalle} />}
      {T === 'N' && <path d="M27.8 13.5c2.2 2.6 3.4 6.2 3 11" fill="none" stroke={detalle} strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />}
      {T === 'R' && <path d="M15.6 17.5h13.8M15.6 29.3h13.8" stroke={detalle} strokeWidth={1.2} />}
      {T === 'K' && <path d="M22.5 20.9v9.6" stroke={detalle} strokeWidth={1.2} />}
    </svg>
  )
}

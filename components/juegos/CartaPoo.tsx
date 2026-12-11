'use client'

import type { CSSProperties, ReactNode } from 'react'
import { CARTAS, PAQUETES, type Clase, type Paquete, type Tipo } from '@/lib/juegos/poo'
import { DorsoDeCarta, useReverso, type DeQuien } from './aspecto'

/**
 * LAS CARTAS DEL POO FIGHTERS: dibujos propios (SVG) de cacas haciendo cosas. Una caca base con varias caras y, encima, lo de cada carta: la rockera
 * con su guitarra, la ninja, el rollo de papel superhéroe, la puerta del ¡Ocupado!… El dorso es el de la colección de cada uno.
 */

// ─── La caca base ───────────────────────────────────────────────────────────────────────────────────────────────────

export type Cara = 'feliz' | 'contento' | 'panico' | 'esfuerzo' | 'malo' | 'tranquilo' | 'guino' | 'triste' | 'oler' | 'ninguna'

const MARRON = { base: '#8B5A2B', luz: '#B07A45', borde: '#4A2A12' }
const ARCOIRIS = ['#EF4444', '#F59E0B', '#22C55E', '#3B82F6']

/** La caca de siempre (en una caja de 100×100), con su cara. `x`, `y`, `s`, `r`: dónde, qué tamaño y cuánto girada */
export function Caca({ x = 0, y = 0, s = 1, r = 0, cara = 'feliz', arcoiris, color = MARRON, children }: { x?: number; y?: number; s?: number; r?: number; cara?: Cara; arcoiris?: boolean; color?: typeof MARRON; children?: ReactNode }) {
  const tier = (i: number) => (arcoiris ? ARCOIRIS[i] : color.base)
  const borde = color.borde
  return (
    <g transform={`translate(${x} ${y}) rotate(${r} 50 60) translate(50 60) scale(${s}) translate(-50 -60)`}>
      <path d="M43 41c-2-8 3-15 12-17-3 4-2 8 2 11 3 2 2 7-2 8z" fill={tier(0)} stroke={borde} strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="50" cy="47" rx="20" ry="9" fill={tier(1 % 4)} stroke={borde} strokeWidth="2" />
      <ellipse cx="44" cy="44" rx="7" ry="2.4" fill="#fff" opacity=".25" />
      <ellipse cx="50" cy="62" rx="29" ry="11" fill={tier(2)} stroke={borde} strokeWidth="2" />
      <ellipse cx="40" cy="58" rx="10" ry="2.8" fill="#fff" opacity=".22" />
      <ellipse cx="50" cy="79" rx="38" ry="13" fill={tier(3)} stroke={borde} strokeWidth="2" />
      <ellipse cx="34" cy="73" rx="12" ry="3" fill="#fff" opacity=".2" />
      <Cara cara={cara} />
      {children}
    </g>
  )
}

function Ojo({ x, y, r = 5.5, pupila = 2.8, mira = 0 }: { x: number; y: number; r?: number; pupila?: number; mira?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" stroke="#2B1608" strokeWidth="1.2" />
      <circle cx={x + mira} cy={y + 0.5} r={pupila} fill="#1B0E05" />
      <circle cx={x + mira + 1} cy={y - 0.6} r={pupila * 0.32} fill="#fff" />
    </g>
  )
}

function Cara({ cara }: { cara: Cara }) {
  const tinta = '#2B1608'
  switch (cara) {
    case 'ninguna':
      return null
    case 'panico':
      return (
        <g>
          <Ojo x={39} y={74} r={7} pupila={2} />
          <Ojo x={61} y={74} r={7} pupila={2} />
          <path d="M32 64l9 3M68 64l-9 3" stroke={tinta} strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="50" cy="85" rx="5" ry="5.5" fill={tinta} />
          <ellipse cx="50" cy="87" rx="3" ry="2" fill="#E85D75" />
        </g>
      )
    case 'esfuerzo':
      return (
        <g stroke={tinta} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M34 71l7 3-7 3M66 71l-7 3 7 3" />
          <rect x="41" y="81" width="18" height="7" rx="2" fill="#fff" />
          <path d="M45 81v7M50 81v7M55 81v7" strokeWidth="1.2" />
          <circle cx="30" cy="82" r="3" fill="#E85D75" stroke="none" opacity=".6" />
          <circle cx="70" cy="82" r="3" fill="#E85D75" stroke="none" opacity=".6" />
        </g>
      )
    case 'malo':
      return (
        <g>
          <Ojo x={39} y={75} pupila={3} mira={1} />
          <Ojo x={61} y={75} pupila={3} mira={1} />
          <path d="M32 67l11 4M68 67l-11 4" stroke={tinta} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M42 85q9 4 17-4" stroke={tinta} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </g>
      )
    case 'tranquilo':
    case 'oler':
      return (
        <g stroke={tinta} strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M33 75q6-5 12 0M55 75q6-5 12 0" />
          {cara === 'tranquilo' && <path d="M42 83q8 6 16 0" />}
          <circle cx="30" cy="81" r="3" fill="#E85D75" stroke="none" opacity=".5" />
          <circle cx="70" cy="81" r="3" fill="#E85D75" stroke="none" opacity=".5" />
        </g>
      )
    case 'guino':
      return (
        <g>
          <Ojo x={39} y={75} />
          <path d="M55 75q6-5 12 0" stroke={tinta} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M41 82q9 9 18 0z" fill={tinta} />
          <path d="M46 85q4 3 8 0" fill="#E85D75" />
        </g>
      )
    case 'triste':
      return (
        <g>
          <Ojo x={39} y={75} pupila={2.6} />
          <Ojo x={61} y={75} pupila={2.6} />
          <path d="M43 87q7-6 14 0" stroke={tinta} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M63 81q2 4 0 6" stroke="#60A5FA" strokeWidth="2" fill="none" />
        </g>
      )
    case 'contento':
      return (
        <g>
          <Ojo x={39} y={74} />
          <Ojo x={61} y={74} />
          <path d="M40 81q10 12 20 0z" fill={tinta} />
          <path d="M45 85q5 4 10 0" fill="#E85D75" />
          <circle cx="29" cy="81" r="3" fill="#E85D75" opacity=".5" />
          <circle cx="71" cy="81" r="3" fill="#E85D75" opacity=".5" />
        </g>
      )
    default:
      return (
        <g>
          <Ojo x={39} y={75} />
          <Ojo x={61} y={75} />
          <path d="M42 83q8 7 16 0" stroke={tinta} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="29" cy="82" r="3" fill="#E85D75" opacity=".45" />
          <circle cx="71" cy="82" r="3" fill="#E85D75" opacity=".45" />
        </g>
      )
  }
}

// ─── Piezas sueltas ─────────────────────────────────────────────────────────────────────────────────────────────────

const Gota = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <path d={`M${x} ${y}q${-3 * s} ${5 * s} 0 ${7 * s}q${3 * s} ${-2 * s} 0 ${-7 * s}z`} fill="#7DD3FC" stroke="#0369A1" strokeWidth="0.8" />
)
const Nube = ({ x, y, s = 1, color = '#A3E635', op = 0.85 }: { x: number; y: number; s?: number; color?: string; op?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={op}>
    <circle cx="0" cy="0" r="7" fill={color} />
    <circle cx="8" cy="-3" r="8" fill={color} />
    <circle cx="16" cy="1" r="6" fill={color} />
    <circle cx="7" cy="4" r="6" fill={color} />
  </g>
)
const Rayo = ({ x, y, s = 1, color = '#FDE047' }: { x: number; y: number; s?: number; color?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M6 0L0 12h5l-3 10 10-14H7l4-8z" fill={color} stroke="#92400E" strokeWidth="1" strokeLinejoin="round" />
)
const Brillo = ({ x, y, s = 1, color = '#FEF3C7' }: { x: number; y: number; s?: number; color?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-6l1.6 4.4L6 0l-4.4 1.6L0 6l-1.6-4.4L-6 0l4.4-1.6z" fill={color} />
)
/** Una carta pequeñita (para el mazo, el váter, el desatascador…) */
const Cartita = ({ x, y, w = 14, r = 0, color = '#FFF7ED' }: { x: number; y: number; w?: number; r?: number; color?: string }) => (
  <rect x={x} y={y} width={w} height={w * 1.4} rx={2} fill={color} stroke="#7C2D12" strokeWidth="1.2" transform={`rotate(${r} ${x + w / 2} ${y + w * 0.7})`} />
)
const BrazoRelleno = ({ d }: { d: string }) => (
  <g>
    <path d={d} stroke={MARRON.borde} strokeWidth="7.5" strokeLinecap="round" fill="none" />
    <path d={d} stroke={MARRON.base} strokeWidth="4.5" strokeLinecap="round" fill="none" />
  </g>
)

// ─── El dibujo de cada carta ────────────────────────────────────────────────────────────────────────────────────────

export function DibujoPoo({ t }: { t: Tipo }) {
  switch (t) {
    case 'diarrea':
      return (
        <>
          <path d="M6 88q12-9 26-3 10-8 22 0 14-8 26 0 14 1 12 9-40 9-82 3-8-4-4-9z" fill="#7A4A1F" stroke={MARRON.borde} strokeWidth="2" />
          <Caca y={-2} s={0.86} cara="panico">
            <path d="M28 66q-2 8 1 12M74 64q2 7-1 12M38 50q-1 5 1 8" stroke={MARRON.borde} strokeWidth="2" fill="none" />
          </Caca>
          <circle cx="14" cy="60" r="4" fill="#7A4A1F" />
          <circle cx="86" cy="54" r="5" fill="#7A4A1F" />
          <circle cx="20" cy="40" r="2.6" fill="#7A4A1F" />
          <circle cx="82" cy="34" r="3" fill="#7A4A1F" />
          <text x="78" y="22" fontSize="16" fontWeight="900" fill="#FDE047" stroke="#7F1D1D" strokeWidth="1">!!</text>
        </>
      )
    case 'papel':
      return (
        <>
          <path d="M30 42q-18 28-8 52 16-10 28 0 12-10 28 0 10-24-8-52z" fill="#E11D48" stroke="#881337" strokeWidth="2" />
          <path d="M28 38l-12-16M72 38l12-16" stroke="#E5E7EB" strokeWidth="8" strokeLinecap="round" />
          <circle cx="15" cy="20" r="5" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.5" />
          <circle cx="85" cy="20" r="5" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.5" />
          <rect x="28" y="30" width="44" height="54" rx="6" fill="#FAFAFA" stroke="#9CA3AF" strokeWidth="2" />
          <path d="M72 46h7v44l-7-5z" fill="#FFFFFF" stroke="#9CA3AF" strokeWidth="1.5" />
          <path d="M72 58h7M72 70h7M72 82h7" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="1.5 1.5" />
          <ellipse cx="50" cy="30" rx="22" ry="7" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="2" />
          <ellipse cx="50" cy="30" rx="8" ry="3" fill="#C9B08A" />
          <path d="M32 44h36v9H32z" fill="#2563EB" />
          <circle cx="42" cy="48.5" r="3" fill="#fff" />
          <circle cx="58" cy="48.5" r="3" fill="#fff" />
          <circle cx="42.6" cy="49" r="1.4" fill="#111" />
          <circle cx="58.6" cy="49" r="1.4" fill="#111" />
          <path d="M43 60q7 6 14 0" stroke="#111" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="50" cy="73" r="7" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
          <text x="50" y="76.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#B45309">P</text>
        </>
      )
    case 'ocupado':
      return (
        <>
          <ellipse cx="50" cy="14" rx="15" ry="9" fill={MARRON.base} stroke={MARRON.borde} strokeWidth="2" />
          <circle cx="45" cy="13" r="3.4" fill="#fff" />
          <circle cx="55" cy="13" r="3.4" fill="#fff" />
          <circle cx="46.5" cy="13.5" r="1.6" fill="#111" />
          <circle cx="56.5" cy="13.5" r="1.6" fill="#111" />
          <rect x="20" y="17" width="60" height="80" rx="3" fill="#A16207" stroke="#713F12" strokeWidth="2" />
          <rect x="26" y="46" width="48" height="20" rx="2" fill="none" stroke="#713F12" strokeWidth="1.5" opacity=".6" />
          <rect x="26" y="70" width="48" height="22" rx="2" fill="none" stroke="#713F12" strokeWidth="1.5" opacity=".6" />
          <rect x="24" y="24" width="52" height="16" rx="3" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" />
          <text x="50" y="35.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fff" letterSpacing=".5">OCUPADO</text>
          <circle cx="71" cy="62" r="3.5" fill="#FCD34D" stroke="#78350F" strokeWidth="1.2" />
          <path d="M66 70a5 5 0 0 1 10 0z" fill="#DC2626" />
        </>
      )
    case 'laxante':
      return (
        <>
          <path d="M4 52h16M2 62h20M6 72h14" stroke="#FFF" strokeWidth="3" strokeLinecap="round" opacity=".8" />
          <Nube x={14} y={84} s={0.7} color="#E5E7EB" op={0.8} />
          <path d="M44 86l-8 10h-8M60 86l10 8h7" stroke={MARRON.borde} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <ellipse cx="27" cy="96" rx="6" ry="3" fill="#fff" stroke="#111" strokeWidth="1" />
          <ellipse cx="78" cy="94" rx="6" ry="3" fill="#fff" stroke="#111" strokeWidth="1" />
          <Caca x={6} y={0} s={0.78} r={-10} cara="panico" />
          <Gota x={78} y={30} />
          <Gota x={84} y={42} s={0.8} />
          <g transform="rotate(-35 78 16)">
            <rect x="66" y="10" width="24" height="11" rx="5.5" fill="#fff" stroke="#991B1B" strokeWidth="1.5" />
            <path d="M78 10h6.5a5.5 5.5 0 0 1 0 11H78z" fill="#EF4444" />
          </g>
        </>
      )
    case 'aguantarse':
      return (
        <>
          <Caca y={-4} s={0.92} cara="esfuerzo" />
          <path d="M40 92l20-6M40 86l20 6" stroke={MARRON.borde} strokeWidth="5" strokeLinecap="round" />
          <Gota x={20} y={40} />
          <Gota x={82} y={36} />
          <Gota x={88} y={52} s={0.7} />
          <Rayo x={16} y={12} s={0.8} />
          <Rayo x={74} y={8} s={0.8} />
        </>
      )
    case 'olfatear':
      return (
        <>
          <path d="M6 30q8-6 4-12M14 34q8-6 4-12M22 36q8-6 4-12" stroke="#84CC16" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <Caca x={-4} y={4} s={0.84} cara="oler">
            <ellipse cx="50" cy="79" rx="7" ry="5" fill="#F9A8D4" stroke={MARRON.borde} strokeWidth="1.5" />
          </Caca>
          <circle cx="78" cy="32" r="12" fill="#BAE6FD" fillOpacity=".5" stroke="#1E3A8A" strokeWidth="3" />
          <path d="M86 41l9 10" stroke="#78350F" strokeWidth="5" strokeLinecap="round" />
          <Cartita x={72} y={24} w={9} color="#FDE68A" />
        </>
      )
    case 'cadena':
      return (
        <>
          <rect x="28" y="6" width="44" height="22" rx="4" fill="#F8FAFC" stroke="#64748B" strokeWidth="2" />
          <rect x="60" y="10" width="10" height="4" rx="2" fill="#94A3B8" />
          <path d="M70 12q6 4 6 12" stroke="#94A3B8" strokeWidth="1.6" fill="none" strokeDasharray="2 1.5" />
          <circle cx="76" cy="26" r="2.4" fill="#CBD5E1" stroke="#64748B" />
          <path d="M22 44q0 34 28 34t28-34z" fill="#F8FAFC" stroke="#64748B" strokeWidth="2" />
          <rect x="38" y="76" width="24" height="16" rx="3" fill="#F8FAFC" stroke="#64748B" strokeWidth="2" />
          <ellipse cx="50" cy="44" rx="30" ry="12" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
          <ellipse cx="50" cy="45" rx="22" ry="8" fill="#38BDF8" />
          <path d="M34 45q16-12 30 0M38 46q12-8 22 0M43 46q7-4 12 0" stroke="#E0F2FE" strokeWidth="1.8" fill="none" />
          <Caca x={0} y={-17} s={0.24} r={20} cara="contento" />
          <path d="M60 30l4-4M63 34l5-2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </>
      )
    case 'pasame':
      return (
        <>
          <rect x="6" y="6" width="50" height="66" rx="2" fill="#CBD5E1" stroke="#475569" strokeWidth="2" />
          <circle cx="48" cy="40" r="2.4" fill="#475569" />
          <rect x="0" y="86" width="100" height="14" fill="#E2E8F0" opacity=".5" />
          <BrazoRelleno d="M20 80q20 2 38 0" />
          <path d="M58 80q4-6 8-6M58 80q6-2 9 1M58 80q5 3 7 6" stroke={MARRON.borde} strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M60 12h32a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H76l-8 8 1-8h-9a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill="#fff" stroke="#334155" strokeWidth="1.6" />
          <rect x="66" y="18" width="16" height="18" rx="2.5" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1.4" />
          <ellipse cx="74" cy="18" rx="8" ry="2.6" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1.2" />
          <text x="90" y="33" textAnchor="middle" fontSize="12" fontWeight="900" fill="#334155">?</text>
        </>
      )
    case 'rockera':
      return (
        <>
          <Caca y={2} s={0.9} cara="malo">
            <path d="M40 40l2-12 5 9 3-14 4 13 5-10 1 13" fill="#EC4899" stroke="#831843" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M47 85q3 7 6 0" fill="#E85D75" />
          </Caca>
          <g transform="rotate(-30 50 70)">
            <rect x="46" y="20" width="6" height="44" rx="2" fill="#78350F" />
            <rect x="44" y="14" width="10" height="9" rx="2" fill="#1F2937" />
            <path d="M38 64q-6 10 4 16 8 4 10-2 4 6 10 2 10-6 2-16-6-4-13-4-8 0-13 4z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.8" />
            <circle cx="49" cy="72" r="2.5" fill="#1F2937" />
          </g>
          <Rayo x={80} y={10} s={0.8} />
          <Rayo x={6} y={20} s={0.6} />
        </>
      )
    case 'ninja':
      return (
        <>
          <Caca y={2} s={0.92} cara="malo">
            <rect x="21" y="56" width="58" height="9" rx="3" fill="#111827" />
            <path d="M79 58q12-4 16 4M79 62q10 2 12 10" stroke="#111827" strokeWidth="4" strokeLinecap="round" fill="none" />
            <rect x="21" y="58.5" width="58" height="2" fill="#DC2626" />
          </Caca>
          <g transform="translate(80 20) rotate(20)">
            <path d="M0-10l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#9CA3AF" stroke="#374151" strokeWidth="1.2" />
            <circle r="2" fill="#374151" />
          </g>
          <path d="M8 30l14 4M10 40l10 2" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".6" />
        </>
      )
    case 'culturista':
      return (
        <>
          <BrazoRelleno d="M16 66q-10-10-4-22" />
          <BrazoRelleno d="M84 66q10-10 4-22" />
          <circle cx="11" cy="56" r="5" fill={MARRON.base} stroke={MARRON.borde} strokeWidth="1.5" />
          <circle cx="89" cy="56" r="5" fill={MARRON.base} stroke={MARRON.borde} strokeWidth="1.5" />
          <rect x="2" y="34" width="22" height="5" rx="2" fill="#475569" />
          <rect x="0" y="30" width="5" height="13" rx="1.5" fill="#1F2937" />
          <rect x="21" y="30" width="5" height="13" rx="1.5" fill="#1F2937" />
          <rect x="76" y="34" width="22" height="5" rx="2" fill="#475569" />
          <rect x="74" y="30" width="5" height="13" rx="1.5" fill="#1F2937" />
          <rect x="95" y="30" width="5" height="13" rx="1.5" fill="#1F2937" />
          <Caca y={2} s={0.86} cara="contento">
            <rect x="30" y="44" width="40" height="5" rx="2" fill="#EF4444" />
          </Caca>
          <Gota x={30} y={22} s={0.7} />
        </>
      )
    case 'gafas':
      return (
        <>
          <Caca y={0} s={0.92} cara="feliz">
            <circle cx="39" cy="75" r="9" fill="none" stroke="#111827" strokeWidth="2.6" />
            <circle cx="61" cy="75" r="9" fill="none" stroke="#111827" strokeWidth="2.6" />
            <path d="M48 75h4M30 73l-6-2M70 73l6-2" stroke="#111827" strokeWidth="2.4" />
          </Caca>
          <g transform="translate(64 76) rotate(-8)">
            <path d="M0 0q10-4 18 0v16q-8-4-18 0z" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.4" />
            <path d="M18 0q8-4 16 0v16q-8-4-16 0z" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="1.4" />
          </g>
          <path d="M34 12h32l-16-8z" fill="#111827" />
          <rect x="44" y="12" width="12" height="5" fill="#111827" />
          <path d="M66 12q4 4 2 10" stroke="#F59E0B" strokeWidth="1.6" fill="none" />
        </>
      )
    case 'princesa':
      return (
        <>
          <Caca y={4} s={0.88} cara="tranquilo" color={{ base: '#9A6233', luz: '#C08A54', borde: '#4A2A12' }}>
            <path d="M40 24l4 8 6-10 6 10 4-8 2 12H38z" fill="#FBBF24" stroke="#92400E" strokeWidth="1.4" strokeLinejoin="round" />
            <circle cx="50" cy="30" r="2" fill="#EC4899" />
            <path d="M33 72l-3-3M36 70l-1-4M67 72l3-3M64 70l1-4" stroke="#2B1608" strokeWidth="1.4" strokeLinecap="round" />
          </Caca>
          <path d="M84 86L70 50" stroke="#F9A8D4" strokeWidth="3" strokeLinecap="round" />
          <path d="M70 38l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.2" />
          <Brillo x={16} y={24} />
          <Brillo x={86} y={20} s={0.7} />
          <Brillo x={12} y={60} s={0.6} />
        </>
      )
    case 'salvaje':
      return (
        <>
          <Caca y={2} s={0.9} cara="guino" arcoiris />
          <Brillo x={14} y={20} s={1.2} color="#FDE047" />
          <Brillo x={86} y={26} s={0.9} color="#F9A8D4" />
          <Brillo x={18} y={64} s={0.8} color="#A5F3FC" />
          <Brillo x={84} y={66} s={1} color="#BBF7D0" />
          <text x="50" y="18" textAnchor="middle" fontSize="16" fontWeight="900" fill="#fff" stroke="#6D28D9" strokeWidth="1.2">?</text>
        </>
      )
    case 'retortijon':
      return (
        <>
          <Nube x={20} y={14} s={1.6} color="#64748B" op={1} />
          <Nube x={46} y={10} s={1.4} color="#475569" op={1} />
          <Rayo x={30} y={24} s={1.1} />
          <Rayo x={58} y={22} s={0.9} />
          <Caca y={14} s={0.72} cara="panico" />
          <path d="M14 70q4 4 0 8M86 70q-4 4 0 8" stroke="#FDE047" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      )
    case 'desatascador':
      return (
        <>
          <Cartita x={18} y={28} w={30} r={-6} />
          <Cartita x={20} y={34} w={30} r={-2} />
          <Cartita x={22} y={40} w={30} r={3} color="#FDE68A" />
          <path d="M58 92l22-60" stroke="#92400E" strokeWidth="6" strokeLinecap="round" />
          <path d="M42 88q2-14 16-14t16 14z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2" transform="rotate(20 58 84)" />
          <Caca x={32} y={-38} s={0.36} cara="malo" />
          <path d="M14 84q6 4 12 0M10 92q10 4 20 0" stroke="#fff" strokeWidth="2" fill="none" opacity=".7" />
        </>
      )
    case 'cola':
    case 'colaya':
      return (
        <>
          <rect x="74" y="10" width="22" height="84" rx="2" fill="#A16207" stroke="#713F12" strokeWidth="2" />
          <circle cx="78" cy="56" r="2.4" fill="#FCD34D" />
          <rect x="76" y="20" width="18" height="8" rx="1.5" fill={t === 'colaya' ? '#22C55E' : '#DC2626'} />
          <Caca x={-30} y={12} s={0.36} cara="panico" />
          <Caca x={-8} y={12} s={0.36} cara="triste" />
          <Caca x={14} y={12} s={0.36} cara="esfuerzo" />
          {t === 'colaya' ? (
            <>
              <Rayo x={30} y={6} s={1.4} />
              <text x="50" y="30" textAnchor="middle" fontSize="15" fontWeight="900" fill="#FDE047" stroke="#7C2D12" strokeWidth="1.2">¡YA!</text>
            </>
          ) : (
            <>
              <circle cx="28" cy="20" r="11" fill="#fff" stroke="#334155" strokeWidth="2" />
              <path d="M28 13v7l5 3" stroke="#334155" strokeWidth="2" strokeLinecap="round" fill="none" />
            </>
          )}
        </>
      )
    case 'panal':
      return (
        <>
          <Caca y={-2} s={0.9} cara="contento">
            <path d="M13 80q4 12 37 13 33-1 37-13-6-6-37-6t-37 6z" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2" />
            <path d="M24 78q26 8 52 0" stroke="#CBD5E1" strokeWidth="1.5" fill="none" />
          </Caca>
          <g transform="translate(62 78)">
            <ellipse cx="0" cy="0" rx="5" ry="3" fill="#7DD3FC" stroke="#0369A1" strokeWidth="1" />
            <path d="M-6-1h12" stroke="#0369A1" strokeWidth="1.2" />
          </g>
          <circle cx="50" cy="82" r="4.5" fill="#F9A8D4" stroke="#BE185D" strokeWidth="1.2" />
          <Brillo x={16} y={26} color="#BAE6FD" />
          <Brillo x={84} y={30} s={0.8} color="#FBCFE8" />
        </>
      )
    case 'estrenimiento':
      return (
        <>
          <Caca y={-2} s={0.9} cara="esfuerzo" />
          <path d="M10 52q40 14 80-6M12 70q40 12 78-4" stroke="#94A3B8" strokeWidth="4" strokeDasharray="6 3" fill="none" />
          <rect x="40" y="58" width="20" height="16" rx="3" fill="#FBBF24" stroke="#92400E" strokeWidth="1.6" />
          <path d="M44 58v-5a6 6 0 0 1 12 0v5" stroke="#6B7280" strokeWidth="3" fill="none" />
          <circle cx="50" cy="65" r="2" fill="#92400E" />
          <text x="86" y="22" textAnchor="middle" fontSize="16" fontWeight="900" fill="#EF4444">!!</text>
        </>
      )
    case 'rollo':
      return (
        <>
          <rect x="34" y="34" width="32" height="40" rx="5" fill="#FAFAFA" stroke="#9CA3AF" strokeWidth="2" />
          <ellipse cx="50" cy="34" rx="16" ry="5" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="2" />
          <ellipse cx="50" cy="34" rx="6" ry="2" fill="#C9B08A" />
          <path d="M22 30a30 30 0 0 1 44-20" stroke="#F97316" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M66 4l2 9-9 1" stroke="#F97316" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M78 78a30 30 0 0 1-44 20" stroke="#F97316" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M34 104l-2-9 9-1" stroke="#F97316" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -8)" />
          <Cartita x={6} y={52} w={14} />
          <Cartita x={80} y={14} w={14} color="#FDE68A" />
          <circle cx="45" cy="52" r="2" fill="#111" />
          <circle cx="55" cy="52" r="2" fill="#111" />
          <path d="M45 60q5 4 10 0" stroke="#111" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      )
    case 'vater':
      return (
        <>
          <ellipse cx="50" cy="68" rx="40" ry="22" fill="#F1F5F9" stroke="#64748B" strokeWidth="2" />
          <ellipse cx="50" cy="68" rx="30" ry="15" fill="#38BDF8" stroke="#64748B" strokeWidth="1.5" />
          <path d="M28 68q22-14 44 0M34 70q16-9 32 0M42 70q8-5 16 0" stroke="#E0F2FE" strokeWidth="1.8" fill="none" />
          <Cartita x={22} y={14} w={14} r={-25} />
          <Cartita x={44} y={6} w={14} r={10} color="#FDE68A" />
          <Cartita x={64} y={18} w={14} r={30} color="#FBCFE8" />
          <path d="M28 40l6 10M52 32v14M74 44l-4 8" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".8" />
        </>
      )
    case 'fetida':
      return (
        <>
          <Nube x={8} y={58} s={1} />
          <Nube x={68} y={64} s={1.1} />
          <Nube x={60} y={20} s={0.8} />
          <circle cx="46" cy="58" r="26" fill="#1F2937" stroke="#030712" strokeWidth="2" />
          <ellipse cx="37" cy="48" rx="7" ry="4" fill="#fff" opacity=".18" />
          <rect x="54" y="28" width="12" height="9" rx="2" fill="#4B5563" transform="rotate(35 60 32)" />
          <path d="M64 28q6-10 14-8" stroke="#A16207" strokeWidth="2.4" fill="none" />
          <path d="M80 14l2 5 5 1-4 3 1 5-4-3-5 2 2-5-3-4 5 0z" fill="#F97316" />
          <circle cx="38" cy="60" r="4" fill="#A3E635" />
          <circle cx="54" cy="60" r="4" fill="#A3E635" />
          <path d="M38 72q8 5 16 0" stroke="#A3E635" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      )
    case 'manchar':
      return (
        <>
          <rect x="12" y="10" width="46" height="66" rx="5" fill="#FFF7ED" stroke="#9A3412" strokeWidth="2" transform="rotate(-8 35 43)" />
          <g transform="rotate(-8 35 43)" fill="#8B5A2B" opacity=".92">
            <circle cx="35" cy="44" r="12" />
            <circle cx="25" cy="35" r="6" />
            <circle cx="46" cy="34" r="5" />
            <circle cx="47" cy="53" r="6" />
            <circle cx="26" cy="54" r="5" />
            <circle cx="19" cy="44" r="3" />
            <circle cx="52" cy="44" r="3" />
          </g>
          <circle cx="54" cy="24" r="3" fill="#8B5A2B" />
          <circle cx="16" cy="70" r="2.5" fill="#8B5A2B" />
          <Caca x={30} y={20} s={0.48} cara="malo" />
          <path d="M92 40L74 66" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
          <path d="M70 68l6-6 4 4-6 8z" fill="#8B5A2B" stroke="#4A2A12" strokeWidth="1" />
        </>
      )
    case 'apagon':
      return (
        <>
          <g transform="translate(50 22)">
            <path d="M-10 4a10 10 0 1 1 20 0c0 5-4 7-4 11h-12c0-4-4-6-4-11z" fill="#334155" stroke="#94A3B8" strokeWidth="1.5" />
            <rect x="-6" y="15" width="12" height="6" rx="1.5" fill="#64748B" />
            <path d="M-3 0l3 4 3-4" stroke="#94A3B8" strokeWidth="1.2" fill="none" />
          </g>
          <ellipse cx="38" cy="66" rx="9" ry="7" fill="#F8FAFC" />
          <ellipse cx="62" cy="66" rx="9" ry="7" fill="#F8FAFC" />
          <circle cx="40" cy="67" r="3.6" fill="#0F172A" />
          <circle cx="60" cy="67" r="3.6" fill="#0F172A" />
          <path d="M28 56l10 3M72 56l-10 3" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="80" y="40" width="12" height="18" rx="2" fill="#E2E8F0" />
          <rect x="83" y="50" width="6" height="6" rx="1" fill="#475569" />
          <text x="18" y="36" fontSize="10" fontWeight="800" fill="#94A3B8">z</text>
          <text x="12" y="26" fontSize="7" fontWeight="800" fill="#94A3B8">z</text>
        </>
      )
    case 'gemelos':
      return (
        <>
          <Nube x={2} y={64} s={0.9} />
          <Nube x={78} y={64} s={0.9} />
          <Caca x={-16} y={16} s={0.52} cara="malo" />
          <Caca x={16} y={16} s={0.52} cara="guino" />
          <path d="M10 52q-6-2-8-8M90 52q6-2 8-8" stroke="#A3E635" strokeWidth="2" fill="none" strokeLinecap="round" />
          <text x="50" y="22" textAnchor="middle" fontSize="16" fontWeight="900" fill="#FDE047" stroke="#365314" strokeWidth="1">×2</text>
        </>
      )
    case 'tierra':
      return (
        <>
          <path d="M0 82q22-22 50-18t50 18v18H0z" fill="#92400E" />
          <path d="M8 84q10-6 18-2M60 76q10-4 20 2" stroke="#78350F" strokeWidth="2" fill="none" />
          <Cartita x={40} y={60} w={16} r={12} />
          <path d="M70 12l-18 46" stroke="#A16207" strokeWidth="5" strokeLinecap="round" />
          <path d="M46 52l12 6-6 14-10-6z" fill="#9CA3AF" stroke="#374151" strokeWidth="1.6" />
          <Caca x={8} y={-28} s={0.44} cara="tranquilo" />
          <circle cx="30" cy="54" r="2.4" fill="#92400E" />
          <circle cx="22" cy="48" r="1.8" fill="#92400E" />
        </>
      )
    case 'atracon':
      return (
        <>
          <Caca y={6} s={0.86} cara="ninguna">
            <circle cx="39" cy="64" r="5" fill="#fff" stroke="#2B1608" strokeWidth="1.2" />
            <circle cx="61" cy="64" r="5" fill="#fff" stroke="#2B1608" strokeWidth="1.2" />
            <circle cx="40" cy="65" r="2.4" fill="#111" />
            <circle cx="60" cy="65" r="2.4" fill="#111" />
            <ellipse cx="50" cy="80" rx="11" ry="7" fill="#2B1608" />
          </Caca>
          <g transform="translate(68 82)">
            <path d="M-16-2q16-16 32 0z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.4" />
            <rect x="-17" y="-2" width="34" height="4" rx="2" fill="#22C55E" />
            <rect x="-16" y="2" width="32" height="5" rx="2" fill="#7C2D12" />
            <rect x="-17" y="7" width="34" height="3" rx="1.5" fill="#FDE047" />
            <path d="M-16 10q16 8 32 0z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.4" />
            <circle cx="-6" cy="-7" r="0.9" fill="#FEF3C7" />
            <circle cx="3" cy="-9" r="0.9" fill="#FEF3C7" />
          </g>
          <text x="16" y="24" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff" stroke="#7C2D12" strokeWidth="1">×3</text>
          <circle cx="20" cy="90" r="1.6" fill="#F59E0B" />
          <circle cx="80" cy="92" r="1.6" fill="#F59E0B" />
        </>
      )
    case 'cena':
      return (
        <>
          <ellipse cx="66" cy="84" rx="30" ry="8" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.6" />
          <path d="M44 80q-4-20 20-22 24 0 22 20-2 6-20 6t-22-4z" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.6" />
          <path d="M84 66l8-6M88 70l8-2" stroke="#FEF3C7" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="58" cy="66" rx="8" ry="3" fill="#FDBA74" opacity=".6" />
          <Caca x={-20} y={8} s={0.6} cara="contento">
            <path d="M34 42q10-22 30-12l8 14q-20-6-38-2z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" />
            <path d="M32 44q18-6 40 0" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
            <circle cx="74" cy="44" r="4.5" fill="#fff" />
          </Caca>
          <path d="M80 8q6 6 0 12-6-6 0-12zM90 12q4 6-2 10-4-6 2-10z" fill="#16A34A" />
          <circle cx="84" cy="18" r="2.4" fill="#DC2626" />
        </>
      )
    case 'chivatazo':
      return (
        <>
          <Caca x={-14} y={8} s={0.78} cara="malo">
            <BrazoRelleno d="M70 72q10-6 10-16" />
          </Caca>
          <path d="M66 26h26a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H80l-8 6 2-6h-8a5 5 0 0 1-5-5V31a5 5 0 0 1 5-5z" fill="#fff" stroke="#334155" strokeWidth="1.5" />
          <Cartita x={66} y={31} w={8} />
          <Cartita x={75} y={31} w={8} color="#FDE68A" />
          <Cartita x={84} y={31} w={8} color="#FBCFE8" />
          <text x="20" y="22" fontSize="11" fontWeight="900" fill="#fff" fontStyle="italic">psst…</text>
        </>
      )
    case 'melopido':
      return (
        <>
          <Caca y={8} s={0.82} cara="contento">
            <BrazoRelleno d="M76 70q14-16 8-40" />
          </Caca>
          <Cartita x={72} y={16} w={16} r={14} color="#FDE68A" />
          <Brillo x={64} y={10} s={1.1} color="#FEF3C7" />
          <Brillo x={96} y={30} s={0.8} color="#FEF3C7" />
          <text x="26" y="24" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fff" stroke="#7C2D12" strokeWidth="1">¡Mía!</text>
        </>
      )
  }
}

// ─── La carta entera ────────────────────────────────────────────────────────────────────────────────────────────────

/** El fondo de cada carta: las bombas en rojo oscuro, el papel en azul, el ¡Ocupado! en rojo y cada acción con su color */
export const FONDO_POO: Record<Tipo, [string, string]> = {
  diarrea: ['#7F1D1D', '#3B0A0A'],
  retortijon: ['#4C1D95', '#1E1B4B'],
  papel: ['#38BDF8', '#0369A1'],
  ocupado: ['#F87171', '#B91C1C'],
  laxante: ['#FB923C', '#C2410C'],
  aguantarse: ['#FCD34D', '#D97706'],
  olfatear: ['#A3E635', '#4D7C0F'],
  cadena: ['#67E8F9', '#0E7490'],
  pasame: ['#C4B5FD', '#6D28D9'],
  rockera: ['#F9A8D4', '#BE185D'],
  ninja: ['#94A3B8', '#334155'],
  culturista: ['#FDBA74', '#EA580C'],
  gafas: ['#93C5FD', '#1D4ED8'],
  princesa: ['#F5D0FE', '#C026D3'],
  salvaje: ['#FDE68A', '#7C3AED'],
  desatascador: ['#FCA5A5', '#991B1B'],
  cola: ['#FDE68A', '#B45309'],
  colaya: ['#BEF264', '#15803D'],
  panal: ['#BAE6FD', '#F9A8D4'],
  estrenimiento: ['#D6D3D1', '#57534E'],
  rollo: ['#FED7AA', '#EA580C'],
  vater: ['#A5F3FC', '#0891B2'],
  fetida: ['#BEF264', '#3F6212'],
  manchar: ['#E7C9A9', '#92400E'],
  apagon: ['#1E293B', '#020617'],
  gemelos: ['#D9F99D', '#65A30D'],
  tierra: ['#D6B38A', '#78350F'],
  atracon: ['#FEF08A', '#CA8A04'],
  cena: ['#FCA5A5', '#15803D'],
  chivatazo: ['#E9D5FF', '#7E22CE'],
  melopido: ['#FDE047', '#EA580C'],
}

const PAQUETE_CORTO: Record<Paquete, string> = { retortijones: 'Retortijones', panales: 'Pañales', pedos: 'Pedos' }

/**
 * LA CLASE DE CADA CARTA, para reconocerla de un vistazo: un sello en la esquina con su dibujo y su color, y el marco (las bombas, oscuro; las cacas,
 * de cartón). En la carta grande y en «¿Qué hace?», también el nombre de la clase.
 */
export const CLASES_POO: Record<Clase, { nombre: string; color: string; marco: string }> = {
  bomba: { nombre: 'Bomba', color: '#DC2626', marco: '#2A1414' },
  defensa: { nombre: 'Defensa', color: '#0284C7', marco: '#FFFBF2' },
  respuesta: { nombre: 'Respuesta', color: '#E11D48', marco: '#FFFBF2' },
  accion: { nombre: 'Acción', color: '#EA580C', marco: '#FFFBF2' },
  caca: { nombre: 'Caca', color: '#8B5A2B', marco: '#F5E4CC' },
  pasiva: { nombre: 'Pasiva', color: '#9333EA', marco: '#FFFBF2' },
}

/** El dibujito de cada clase (en blanco, en una caja de 20×20) */
export function IconoDeClase({ clase, tam = 12 }: { clase: Clase; tam?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={tam} height={tam} aria-hidden>
      {clase === 'bomba' ? (
        <g>
          <circle cx="9" cy="12" r="6" fill="#fff" />
          <path d="M12.5 7.5l2.2-2.2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <circle cx="16" cy="4" r="2" fill="#FDE047" />
        </g>
      ) : clase === 'defensa' ? (
        <path d="M10 2l6.5 2.6v5.2c0 4-2.8 6.6-6.5 8.2C6.3 16.4 3.5 13.8 3.5 9.8V4.6z" fill="#fff" />
      ) : clase === 'respuesta' ? (
        <g>
          <path d="M7 2h6l5 5v6l-5 5H7l-5-5V7z" fill="#fff" />
          <rect x="5.5" y="8.6" width="9" height="2.8" rx="1" fill={CLASES_POO.respuesta.color} />
        </g>
      ) : clase === 'accion' ? (
        <path d="M11.5 1L4 11.2h5.2L8 19l8-10.6h-5.3z" fill="#fff" />
      ) : clase === 'caca' ? (
        <g fill="#fff">
          <ellipse cx="10" cy="15.5" rx="7.5" ry="3" />
          <ellipse cx="10" cy="11" rx="5.5" ry="2.6" />
          <ellipse cx="10" cy="7" rx="3.4" ry="2.1" />
          <path d="M9 5c-.4-1.8.8-3.2 2.6-3.6-.6.9-.4 1.8.4 2.4z" />
        </g>
      ) : (
        <g>
          <circle cx="10" cy="10" r="7.5" fill="none" stroke="#fff" strokeWidth="2.2" />
          <path d="M10 5.5V10l3 2" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </g>
      )}
    </svg>
  )
}

/** El sello redondo de la clase, para la esquina de la carta */
function SelloDeClase({ clase, tam }: { clase: Clase; tam: number }) {
  return (
    <div
      style={{
        width: tam,
        height: tam,
        borderRadius: 999,
        background: CLASES_POO[clase].color,
        boxShadow: `0 0 0 ${Math.max(1, Math.round(tam * 0.08))}px rgba(255,255,255,.9), 0 1px 3px rgba(0,0,0,.4)`,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <IconoDeClase clase={clase} tam={Math.round(tam * 0.64)} />
    </div>
  )
}

/** Cómo se juega cada carta, en dos o tres frases: lo que se enseña al tocarla (en la mano, en el montón, en lo que sabes…) */
export function comoSeJuega(t: Tipo): string[] {
  const c = CARTAS[t]
  switch (c.clase) {
    case 'bomba':
      return t === 'retortijon'
        ? ['No se echa: sale al robar.', 'La primera vez vuelve al mazo boca arriba, para que todos la vean venir. La segunda, pierdes: ni el papel te salva.']
        : ['No se echa: sale al robar.', 'Si te sale y no tienes papel higiénico (ni sitio en el pañal), pierdes la partida.']
    case 'defensa':
      return ['No se echa: se gasta sola cuando te sale la Diarrea.', 'Después escondes la Diarrea en el mazo donde quieras, sin que el otro vea dónde. Cada uno empieza con uno.']
    case 'respuesta':
      return ['Se echa justo cuando el otro juega algo, aunque no sea tu turno, y lo anula.', 'El otro te puede contestar con su propio ¡Ocupado! y vuelve a valer.']
    case 'caca':
      return t === 'salvaje'
        ? ['Sola no hace nada: es el comodín de las cacas.', 'Con cualquier otra caca hace pareja (le robas una carta al azar) o trío (le pides la que quieras).']
        : ['Sola no hace nada: se juega con otras iguales.', 'Pareja: le robas una carta al azar. Trío: le pides la que quieras y, si la tiene, te la da.']
    case 'pasiva':
      return ['No se echa: funciona mientras la tengas en la mano.', 'Si te la quitan, pierdes lo que guardabas.']
    case 'accion':
      if (t === 'colaya') return ['Se echa cuando quieras, también en el turno del otro.', 'El otro la puede cortar con un ¡Ocupado!.']
      return c.contra
        ? ['Se echa en tu turno, antes de robar.', 'Va contra el otro: él elige si la corta con un ¡Ocupado! o dice «Vale».']
        : ['Se echa en tu turno, antes de robar. Puedes echar varias seguidas.', 'El otro tiene unos segundos para cortarla con un ¡Ocupado!.']
  }
}

/**
 * «¿QUÉ HACE ESTA CARTA?»: la carta en grande con su texto, su clase, cómo se juega y cuántas hay. Va dentro de un diálogo de la mesa (lo pone el
 * Tapete); `ancho` es el de la carta grande.
 */
export function DetalleDeCartaPoo({ t, ancho, apaisado }: { t: Tipo; ancho: number; apaisado?: boolean }) {
  const c = CARTAS[t]
  const cl = CLASES_POO[c.clase]
  const paquete = c.paquete ? PAQUETES.find((x) => x.id === c.paquete)?.nombre : null
  return (
    <div className={`flex items-center gap-4 ${apaisado ? 'flex-row' : 'flex-col sm:flex-row'}`}>
      <CartaPoo t={t} ancho={ancho} />
      <div className="flex max-w-[300px] flex-col gap-2 text-left">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white" style={{ background: cl.color }}>
            <IconoDeClase clase={c.clase} tam={11} /> {cl.nombre}
          </span>
          {paquete && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/85">Expansión {paquete}</span>}
          {c.contra && <span className="rounded-full bg-amber-300/90 px-2 py-0.5 text-[11px] font-bold text-black">Contra el otro</span>}
        </div>
        <div className="text-lg font-extrabold leading-tight text-white">{c.nombre}</div>
        <div className="text-sm font-semibold leading-snug text-amber-100">{c.texto}</div>
        {comoSeJuega(t).map((x) => (
          <div key={x} className="text-xs leading-snug text-white/75">
            {x}
          </div>
        ))}
        {c.cuantas > 0 && (
          <div className="text-[11px] text-white/50">
            {c.cuantas === 1 ? 'Solo hay una en la baraja' : `Hay ${c.cuantas} en la baraja`}
          </div>
        )}
      </div>
    </div>
  )
}

export interface PropsCartaPoo {
  t: Tipo | null
  /** Ancho en px; el alto es 1,4 veces */
  ancho: number
  bocaAbajo?: boolean
  /** Un aro de luz (seleccionada, la que se puede jugar…) */
  luz?: string
  /** Manchada: a la vista del otro */
  marcada?: boolean
  de?: DeQuien
  style?: CSSProperties
  className?: string
}

export function CartaPoo({ t, ancho, bocaAbajo, luz, marcada, de, style, className }: PropsCartaPoo) {
  const reverso = useReverso(de)
  const alto = Math.round(ancho * 1.4)
  const radio = Math.max(5, Math.round(ancho * 0.09))
  const sombra = `0 1px 2px rgba(0,0,0,.35), 0 ${Math.round(ancho * 0.08)}px ${Math.round(ancho * 0.22)}px -${Math.round(ancho * 0.06)}px rgba(0,0,0,.55)${luz ? `, 0 0 0 2px ${luz}, 0 0 ${Math.round(ancho * 0.3)}px ${luz}` : ''}`
  if (bocaAbajo || !t) {
    return (
      <div className={className} style={{ position: 'relative', flex: '0 0 auto', ...style }}>
        <DorsoDeCarta id={reverso} ancho={ancho} alto={alto} radio={radio} padding={Math.max(3, Math.round(ancho * 0.05))} sombra={sombra} />
        {marcada && <Mancha ancho={ancho} />}
      </div>
    )
  }
  const info = CARTAS[t]
  const [c1, c2] = FONDO_POO[t]
  const conNombre = ancho >= 58
  const conTexto = ancho >= 118
  const conSello = ancho >= 40
  const oscura = t === 'apagon' || t === 'diarrea' || t === 'retortijon'
  const clase = CLASES_POO[info.clase]
  return (
    <div
      className={className}
      aria-label={info.nombre}
      style={{
        position: 'relative',
        width: ancho,
        height: alto,
        borderRadius: radio,
        padding: Math.max(2, Math.round(ancho * 0.045)),
        background: clase.marco,
        boxShadow: sombra,
        flex: '0 0 auto',
        fontFamily: 'var(--font-sora, inherit)',
        ...style,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: Math.max(3, radio - 2),
          background: `radial-gradient(120% 80% at 50% 20%, ${c1} 0%, ${c2} 100%)`,
          boxShadow: `inset 0 0 0 1px rgba(255,255,255,.22), inset 0 -${Math.round(ancho * 0.1)}px ${Math.round(ancho * 0.18)}px rgba(0,0,0,.16)`,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {conNombre && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.round(ancho * 0.26), background: 'linear-gradient(180deg, rgba(0,0,0,.22), rgba(0,0,0,0))', pointerEvents: 'none' }} />}
        {(t === 'diarrea' || t === 'retortijon') && (
          <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(-45deg, rgba(0,0,0,.18) 0 6px, transparent 6px 12px)' }} />
        )}
        {conNombre && (
          <div
            style={{
              position: 'relative',
              marginTop: Math.round(ancho * 0.045),
              padding: `0 ${Math.round(ancho * 0.05)}px`,
              fontSize: Math.max(7, Math.round(ancho * (info.nombre.length > 16 ? 0.074 : info.nombre.length > 11 ? 0.088 : 0.105))),
              lineHeight: 1.05,
              fontWeight: 900,
              textAlign: 'center',
              color: '#fff',
              textShadow: '0 1px 0 rgba(0,0,0,.45), 0 0 6px rgba(0,0,0,.25)',
              letterSpacing: '-0.01em',
              minHeight: Math.round(ancho * 0.12),
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {info.nombre}
          </div>
        )}
        <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" style={{ position: 'relative', width: '92%', flex: '1 1 auto', minHeight: 0, marginTop: conNombre ? 0 : '12%' }} aria-hidden>
          <DibujoPoo t={t} />
        </svg>
        {conTexto && (
          <div
            style={{
              position: 'relative',
              margin: `${Math.round(ancho * 0.02)}px ${Math.round(ancho * 0.05)}px ${Math.round(ancho * 0.05)}px`,
              flex: '0 0 auto',
              padding: `${Math.round(ancho * 0.03)}px ${Math.round(ancho * 0.045)}px`,
              borderRadius: Math.round(ancho * 0.05),
              background: oscura ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.82)',
              color: oscura ? '#FDE68A' : '#1F2937',
              fontSize: Math.round(ancho * (info.texto.length > 62 ? 0.06 : 0.068)),
              lineHeight: 1.2,
              fontWeight: 600,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: Math.max(7, Math.round(ancho * 0.05)),
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: oscura ? '#FCA5A5' : clase.color,
                marginBottom: Math.round(ancho * 0.008),
              }}
            >
              {clase.nombre}
            </div>
            {info.texto}
          </div>
        )}
        {conSello && !conTexto && (
          <div style={{ position: 'absolute', left: Math.round(ancho * 0.045), bottom: Math.round(ancho * 0.045) }}>
            <SelloDeClase clase={info.clase} tam={Math.round(Math.max(11, ancho * 0.17))} />
          </div>
        )}
        {info.paquete && conNombre && (
          <div
            style={{
              position: 'absolute',
              right: Math.round(ancho * 0.04),
              bottom: conTexto ? undefined : Math.round(ancho * 0.04),
              top: conTexto ? Math.round(ancho * 0.2) : undefined,
              padding: `1px ${Math.round(ancho * 0.03)}px`,
              borderRadius: 999,
              background: 'rgba(0,0,0,.35)',
              color: '#fff',
              fontSize: Math.max(6, Math.round(ancho * 0.055)),
              fontWeight: 700,
            }}
          >
            {PAQUETE_CORTO[info.paquete]}
          </div>
        )}
        {/* Brillo de carta plastificada, por encima del dibujo (quieto: no cuesta nada) */}
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(125deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.06) 24%, rgba(255,255,255,0) 40%)', pointerEvents: 'none' }} />
      </div>
      {marcada && <Mancha ancho={ancho} />}
    </div>
  )
}

/** La mancha de «Manchar»: esa carta está a la vista del otro */
function Mancha({ ancho }: { ancho: number }) {
  return (
    <svg viewBox="0 0 40 40" style={{ position: 'absolute', left: -ancho * 0.08, top: -ancho * 0.08, width: ancho * 0.42 }} aria-label="Manchada: el otro la ve">
      <g fill="#8B5A2B" stroke="#4A2A12" strokeWidth="1.2">
        <circle cx="20" cy="18" r="11" />
        <circle cx="10" cy="10" r="5" />
        <circle cx="31" cy="11" r="4.5" />
        <circle cx="30" cy="27" r="5" />
        <circle cx="10" cy="27" r="4" />
      </g>
      <circle cx="34" cy="30" r="2.4" fill="#8B5A2B" />
      <circle cx="16" cy="17" r="2.6" fill="#fff" />
      <circle cx="24" cy="17" r="2.6" fill="#fff" />
      <circle cx="16.6" cy="17.6" r="1.3" fill="#111" />
      <circle cx="24.6" cy="17.6" r="1.3" fill="#111" />
    </svg>
  )
}

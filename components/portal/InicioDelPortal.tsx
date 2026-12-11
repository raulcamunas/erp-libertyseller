'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, BookOpenCheck, Coins, PackageOpen, Receipt, type LucideIcon } from 'lucide-react'
import { ACENTO } from '@/components/ui-ls'
import type { Apartado } from '@/lib/portal/logica'

interface Puerta {
  href: string
  titulo: string
  texto: string
  icono: LucideIcon
  acento: 'personas' | 'cuentas' | 'marca' | 'remesas'
}

const PUERTAS: Record<Apartado, Puerta> = {
  ventas: { href: '/dashboard/mi-sellerboard', titulo: 'Ventas y beneficio', texto: 'Tus ventas, las tarifas de Amazon, la publicidad y el beneficio que te queda, al día y producto a producto.', icono: Coins, acento: 'cuentas' },
  facturas: { href: '/dashboard/mis-facturas', titulo: 'Facturas', texto: 'Todas tus facturas, con lo pagado, lo pendiente y el PDF de cada una.', icono: Receipt, acento: 'marca' },
  informes: { href: '/dashboard/mis-informes', titulo: 'Informes', texto: 'El resumen de cada semana, el informe quincenal y el mensual de tu cuenta de Amazon.', icono: BookOpenCheck, acento: 'personas' },
}
const REMESAS: Puerta = { href: '/dashboard/remesas', titulo: 'Envíos a Amazon', texto: 'Tus remesas a los almacenes de Amazon: qué ha salido, qué ha llegado y qué falta.', icono: PackageOpen, acento: 'remesas' }

const iniciales = (t: string) =>
  t
    .split(/\s+/)
    .filter((p) => /^[\p{L}\p{N}]/u.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || 'LS'

/**
 * EL INICIO DE UN CLIENTE en el ERP (portal, migración 384). Rediseño del 11 dic 2026 (Raúl: «paneles más grandes», «poner el logo del cliente» y sin la frase
 * de debajo del saludo): una cabecera con SU logo (migración 387; sin logo, sus iniciales) y un panel grande de color por cada apartado que tiene.
 * Con un número impar de apartados, el primero ocupa todo el ancho.
 */
export function InicioDelPortal({ nombre, titulo, apartados, conRemesas, logo }: { nombre: string; titulo: string; apartados: Apartado[]; conRemesas: boolean; logo: string | null }) {
  const puertas = [...apartados.map((a) => PUERTAS[a]), ...(conRemesas ? [REMESAS] : [])]
  const nombrePila = nombre.split(/\s+/)[0]
  return (
    <div className="mx-auto w-full max-w-[1080px] pb-10">
      {/* La cabecera: su logo y el saludo */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative mt-1 overflow-hidden rounded-[26px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-6 py-7 sm:px-9 sm:py-9"
      >
        <span aria-hidden className="pointer-events-none absolute -right-28 -top-32 h-[380px] w-[380px] rounded-full blur-[80px]" style={{ background: 'radial-gradient(circle, rgba(242,98,18,0.30), transparent 70%)' }} />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.5]"
          style={{
            backgroundImage: 'radial-gradient(color-mix(in srgb, var(--ls-t4) 35%, transparent) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            maskImage: 'linear-gradient(100deg, transparent 35%, black 100%)',
            WebkitMaskImage: 'linear-gradient(100deg, transparent 35%, black 100%)',
          }}
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          {logo ? (
            <span className="flex h-[92px] min-w-[92px] max-w-[240px] shrink-0 items-center justify-center rounded-[22px] bg-white px-4 py-3 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] sm:h-[108px] sm:min-w-[108px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt={titulo} className="h-full w-auto max-w-[200px] object-contain" />
            </span>
          ) : (
            <span
              className="flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-[22px] text-[34px] font-bold tracking-[-0.03em] text-white shadow-[0_10px_30px_-12px_rgba(242,98,18,0.7)] sm:h-[108px] sm:w-[108px] sm:text-[40px]"
              style={{ background: 'linear-gradient(135deg, #F26212 0%, #FF8A3D 100%)' }}
              aria-hidden
            >
              {iniciales(titulo)}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold uppercase tracking-[0.14em] text-[#FF8A3D]">{titulo}</p>
            <h1 className="mt-1.5 text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--ls-t1)] sm:text-[42px]">Hola, {nombrePila}</h1>
          </div>
        </div>
      </motion.section>

      {puertas.length === 0 ? (
        <div className="mt-5 rounded-[22px] border border-dashed border-[var(--ls-linea)] bg-[var(--ls-sup)] px-5 py-14 text-center text-[14px] text-[var(--ls-t3)]">
          Todavía no tienes nada activado. Tu gestor lo pondrá en marcha en breve.
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {puertas.map((p, i) => (
            <PanelGrande key={p.href} p={p} indice={i} ancho={puertas.length % 2 === 1 && i === 0} />
          ))}
        </div>
      )}
    </div>
  )
}

function PanelGrande({ p, indice, ancho }: { p: Puerta; indice: number; ancho: boolean }) {
  const c = ACENTO[p.acento]
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.08 + indice * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className={ancho ? 'sm:col-span-2' : ''}
    >
      <Link
        href={p.href}
        aria-label={p.titulo}
        className={`group relative flex h-full flex-col overflow-hidden rounded-[22px] border p-6 outline-none transition-all duration-300 hover:-translate-y-[3px] focus-visible:ring-2 focus-visible:ring-[#F26212]/70 sm:p-7 ${ancho ? 'min-h-[190px] sm:flex-row sm:items-center sm:gap-7' : 'min-h-[230px]'}`}
        style={{
          borderColor: `color-mix(in srgb, ${c} 24%, var(--ls-linea))`,
          background: `linear-gradient(150deg, color-mix(in srgb, ${c} 16%, var(--ls-sup)) 0%, var(--ls-sup) 58%)`,
        }}
      >
        {/* Al pasar por encima: el borde y un brillo del color del apartado */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[22px] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 60%, transparent), 0 24px 60px -30px ${c}`, background: `radial-gradient(520px circle at 0% 0%, color-mix(in srgb, ${c} 14%, transparent), transparent 65%)` }}
        />
        {/* El icono grande de fondo */}
        <p.icono aria-hidden className="pointer-events-none absolute -bottom-8 -right-6 h-[170px] w-[170px] opacity-[0.07] transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110" style={{ color: c }} strokeWidth={1.4} />

        <span
          className={`relative flex shrink-0 items-center justify-center rounded-[17px] transition-transform duration-300 group-hover:scale-105 ${ancho ? 'h-14 w-14 sm:h-[72px] sm:w-[72px] sm:rounded-[20px]' : 'h-14 w-14'}`}
          style={{ background: `color-mix(in srgb, ${c} 18%, transparent)`, color: c, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 32%, transparent)` }}
        >
          <p.icono className="h-[26px] w-[26px]" aria-hidden />
        </span>
        <span className={`relative flex flex-col ${ancho ? 'mt-6 sm:mt-0 sm:flex-1' : 'mt-9 flex-1'}`}>
          <span className="block text-[22px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)]">{p.titulo}</span>
          <span className="mt-1.5 block max-w-[460px] text-[13.5px] leading-[1.55] text-[var(--ls-t3)]">{p.texto}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-semibold" style={{ color: c }}>
            Entrar <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
          </span>
        </span>
      </Link>
    </motion.div>
  )
}

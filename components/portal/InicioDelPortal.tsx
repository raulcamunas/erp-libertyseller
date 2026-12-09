'use client'

import { BookOpenCheck, ChevronRight, Coins, PackageOpen, Receipt, type LucideIcon } from 'lucide-react'
import { ACENTO, Tarjeta } from '@/components/ui-ls'
import type { Apartado } from '@/lib/portal/logica'

interface Puerta {
  href: string
  titulo: string
  texto: string
  icono: LucideIcon
  acento: 'marketing' | 'cuentas' | 'marca' | 'remesas'
}

const PUERTAS: Record<Apartado, Puerta> = {
  ventas: { href: '/dashboard/mi-sellerboard', titulo: 'Ventas y beneficio', texto: 'Tus ventas, las tarifas de Amazon, la publicidad y lo que te queda de beneficio, al día y por producto.', icono: Coins, acento: 'cuentas' },
  facturas: { href: '/dashboard/mis-facturas', titulo: 'Facturas', texto: 'Todas tus facturas de Liberty Seller, con lo que está pagado, lo pendiente y el PDF de cada una.', icono: Receipt, acento: 'marca' },
  informes: { href: '/dashboard/mis-informes', titulo: 'Informes', texto: 'Los informes de tu cuenta de Amazon: el resumen de cada semana, el quincenal y el mensual.', icono: BookOpenCheck, acento: 'marketing' },
}
const REMESAS: Puerta = { href: '/dashboard/remesas', titulo: 'Envíos a Amazon', texto: 'Tus remesas a los almacenes de Amazon: qué se ha enviado, qué ha llegado y qué falta.', icono: PackageOpen, acento: 'remesas' }

/** EL INICIO DE UN CLIENTE en el ERP (portal, migración 384): un saludo y una tarjeta por cada apartado que tiene */
export function InicioDelPortal({ nombre, titulo, apartados, conRemesas }: { nombre: string; titulo: string; apartados: Apartado[]; conRemesas: boolean }) {
  const puertas = [...apartados.map((a) => PUERTAS[a]), ...(conRemesas ? [REMESAS] : [])]
  const nombrePila = nombre.split(/\s+/)[0]
  return (
    <div className="mx-auto w-full max-w-[1000px]">
      <div className="mb-6 mt-1">
        <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t4)]">{titulo}</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)] sm:text-[30px]">Hola, {nombrePila}</h1>
        <p className="mt-1.5 max-w-[640px] text-[14px] text-[var(--ls-t3)]">Aquí tienes lo de tu cuenta con Liberty Seller, siempre al día.</p>
      </div>
      {puertas.length === 0 ? (
        <div className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-5 py-10 text-center text-[14px] text-[var(--ls-t3)]">
          Todavía no tienes nada activado. Tu gestor de Liberty Seller lo pondrá en marcha en breve.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {puertas.map((p, i) => (
            <Tarjeta key={p.href} variante="interactiva" href={p.href} acento={p.acento} indice={i} aria-label={p.titulo}>
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: `color-mix(in srgb, ${ACENTO[p.acento]} 14%, transparent)`, color: ACENTO[p.acento] }}>
                  <p.icono className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[16px] font-semibold text-[var(--ls-t1)]">
                    {p.titulo}
                    <ChevronRight className="h-4 w-4 text-[var(--ls-t4)]" aria-hidden />
                  </span>
                  <span className="mt-1 block text-[13.5px] leading-[1.5] text-[var(--ls-t3)]">{p.texto}</span>
                </span>
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
    </div>
  )
}

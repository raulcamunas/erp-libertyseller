import type { Metadata } from 'next'

/**
 * EL SELLERBOARD DEL CLIENTE (migración 366). Aquí NO está el ERP: quien llega es el cliente con su enlace y su clave. No se indexa y no manda a ningún sitio de
 * dónde viene (la dirección lleva el token).
 */
export const metadata: Metadata = {
  title: 'Tus ventas en Amazon · Liberty Seller',
  description: 'Ventas, tarifas, publicidad y beneficio de tu cuenta de Amazon, al día.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default function LayoutDeVentasDelCliente({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[var(--ls-fondo)] text-[var(--ls-t1)]">{children}</div>
}

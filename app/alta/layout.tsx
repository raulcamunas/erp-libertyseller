import type { Metadata } from 'next'

/**
 * EL ALTA DEL CLIENTE (migración 368). Aquí NO está el ERP: quien llega es el cliente con su enlace, para darnos acceso a su tienda y a su publicidad. No se
 * indexa y no manda a ningún sitio de dónde viene (la dirección lleva el token).
 */
export const metadata: Metadata = {
  title: 'Conecta tu cuenta de Amazon · Liberty Seller',
  description: 'Danos acceso a tu tienda y a tu publicidad de Amazon en dos pasos.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default function LayoutDelAlta({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

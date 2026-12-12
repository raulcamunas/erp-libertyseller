import type { ReactNode } from 'react'
import { ZonaDeJuegos } from '@/components/juegos/pantalla'

/** La sala y las mesas: sin las transiciones que el ERP pone a todo (ver ZonaDeJuegos) */
export default function JuegosLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ZonaDeJuegos />
      {children}
    </>
  )
}

'use client'

import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { EntrarConClave } from '@/components/trafico/PanelTrafico'
import { ponerApiDeVentas } from './api'
import { TableroVentas } from './TableroVentas'

/**
 * EL SELLERBOARD DE UN CLIENTE (migración 366): primero la clave; dentro, el tablero de ventas del ERP con SUS cuentas (components/ventas/TableroVentas.tsx en modo
 * cliente). Todas las peticiones van a /api/ventas-cliente/<token> (components/ventas/api.ts), que solo da las cuentas del enlace.
 */
export function PanelDelCliente({ token, titulo, autenticado, cuentaInicial }: { token: string; titulo: string; autenticado: boolean; cuentaInicial: string | null }) {
  const [dentro, setDentro] = useState(autenticado)
  if (!dentro) return <EntrarConClave token={token} titulo={titulo} etiqueta="Ventas y beneficio" ruta={`/api/ventas-cliente/${token}/entrar`} alEntrar={() => setDentro(true)} />
  // Antes de pintar el tablero: que pida a la ruta de este enlace (es un valor del módulo, el mismo en cada pintado)
  ponerApiDeVentas(`/api/ventas-cliente/${token}`)
  const salir = async () => {
    await fetch(`/api/ventas-cliente/${token}/entrar`, { method: 'DELETE' }).catch(() => undefined)
    setDentro(false)
  }
  return (
    <div className="min-h-screen">
      <header className="border-b-[3px] border-[#F26212] bg-[#0E0E0E]">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/logo.png" alt="Liberty Seller" className="h-[22px] w-auto" />
          <button type="button" onClick={salir} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-white/15 px-3 text-[12.5px] font-medium text-white/70 transition-colors hover:border-white/30 hover:text-white">
            <LogOut className="h-3.5 w-3.5" aria-hidden />
            Salir
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-[1500px] px-3 py-5 sm:px-6 sm:py-6">
        <TableroVentas cuentaInicial={cuentaInicial} cliente={{ titulo }} />
      </div>
    </div>
  )
}

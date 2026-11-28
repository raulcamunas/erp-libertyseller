'use client'

import { useState } from 'react'
import { Package } from 'lucide-react'
import { imagenEnTamano } from '@/lib/productos/imagenes'

/**
 * LA FOTO DEL PRODUCTO EN LA PÁGINA PÚBLICA DE ENCAJE. La URL llega con los datos del enlace (el cliente no tiene sesión para pedirla
 * aparte). Sin foto, o si no carga, un paquete en gris.
 */
export function FotoProducto({ url, lado = 44, titulo }: { url: string | null | undefined; lado?: number; titulo?: string }) {
  const [fallo, setFallo] = useState(false)
  const src = !fallo ? imagenEnTamano(url ?? null, lado * 2) : null
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-lg border border-[#EFEBE5] bg-white" style={{ width: lado, height: lado }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={titulo ?? ''} width={lado} height={lado} loading="lazy" className="h-full w-full object-contain" onError={() => setFallo(true)} />
      ) : (
        <Package className="h-1/2 w-1/2 text-[#D5CEC4]" aria-hidden />
      )}
    </span>
  )
}

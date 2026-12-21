'use client'
/**
 * LA HOJA: SOP's se lee en claro, como un documento, aunque el ERP esté en oscuro (sops.css, `.sop-papel`). Quien lo prefiera puede leer con los colores del ERP.
 * Se recuerda en una cookie para que el servidor pinte ya la buena y no haya un parpadeo al abrir. Con el ERP en claro el botón no sale: las dos serían iguales.
 */
import { useCallback, useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Boton } from '@/components/ui-ls'

export type Hoja = 'papel' | 'oscuro'
export const COOKIE_DE_HOJA = 'sops_hoja'

export function useHoja(inicial: Hoja = 'papel') {
  const [hoja, setHoja] = useState<Hoja>(inicial)
  const [erpClaro, setErpClaro] = useState(false)
  useEffect(() => {
    const html = document.documentElement
    const mirar = () => setErpClaro(html.classList.contains('light'))
    mirar()
    const obs = new MutationObserver(mirar)
    obs.observe(html, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  const cambiar = useCallback(() => {
    const otra: Hoja = hoja === 'papel' ? 'oscuro' : 'papel'
    document.cookie = `${COOKIE_DE_HOJA}=${otra}; path=/; max-age=31536000; samesite=lax`
    setHoja(otra)
  }, [hoja])
  return { hoja, cambiar, erpClaro, clase: hoja === 'papel' ? 'sop-papel' : '' }
}

export function BotonDeHoja({ hoja, cambiar, erpClaro }: { hoja: Hoja; cambiar: () => void; erpClaro: boolean }) {
  if (erpClaro) return null
  return (
    <Boton icono={hoja === 'papel' ? Moon : Sun} onClick={cambiar} title={hoja === 'papel' ? 'Leer con los colores oscuros del ERP' : 'Leer en claro, como un documento'}>
      {hoja === 'papel' ? 'Leer en oscuro' : 'Leer en claro'}
    </Boton>
  )
}

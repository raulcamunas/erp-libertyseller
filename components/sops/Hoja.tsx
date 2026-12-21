'use client'
/**
 * LA HOJA: SOP's se lee en fichas («Baldosas», sops.css) en oscuro o en claro. De primeras sale como esté el ERP: con el ERP en oscuro, en oscuro (Raúl, 21 dic 2026:
 * «tiene que salir de primeras en modo oscuro»), en un gris grafito y no en el negro del ERP («se veía muy oscuro»). Con el botón cada uno elige la otra, y se
 * recuerda en una cookie para que el servidor pinte ya la buena y no haya un parpadeo al abrir.
 */
import { useCallback, useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Boton } from '@/components/ui-ls'

export type Hoja = 'papel' | 'oscuro'
export const COOKIE_DE_HOJA = 'sops_hoja'
/** Lo que se guardó en la cookie, o nada si quien lee no ha elegido */
export const hojaDeCookie = (v: string | undefined): Hoja | undefined => (v === 'papel' || v === 'oscuro' ? v : undefined)
export const claseDeHoja = (h: Hoja) => (h === 'papel' ? 'sop-papel' : 'sop-grafito')

export function useHoja(elegida?: Hoja) {
  const [hoja, setHoja] = useState<Hoja>(elegida ?? 'oscuro')
  const [propia, setPropia] = useState(Boolean(elegida))
  // Mientras no haya elegido, sigue al ERP: en claro, claro; en oscuro, oscuro
  useEffect(() => {
    if (propia) return
    const html = document.documentElement
    const mirar = () => setHoja(html.classList.contains('light') ? 'papel' : 'oscuro')
    mirar()
    const obs = new MutationObserver(mirar)
    obs.observe(html, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [propia])
  const cambiar = useCallback(() => {
    const otra: Hoja = hoja === 'papel' ? 'oscuro' : 'papel'
    document.cookie = `${COOKIE_DE_HOJA}=${otra}; path=/; max-age=31536000; samesite=lax`
    setPropia(true)
    setHoja(otra)
  }, [hoja])
  return { hoja, cambiar, clase: claseDeHoja(hoja) }
}

export function BotonDeHoja({ hoja, cambiar }: { hoja: Hoja; cambiar: () => void }) {
  return (
    <Boton icono={hoja === 'papel' ? Moon : Sun} onClick={cambiar} title={hoja === 'papel' ? 'Leer en oscuro' : 'Leer en claro, como un documento'}>
      {hoja === 'papel' ? 'Leer en oscuro' : 'Leer en claro'}
    </Boton>
  )
}

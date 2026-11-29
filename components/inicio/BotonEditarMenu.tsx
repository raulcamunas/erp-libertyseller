'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { EditorDelMenu } from '@/components/layout/EditorDelMenu'
import { getAppById, type AppConfig } from '@/lib/config/apps'
import type { MenuPersonal } from '@/lib/layout/menu-personal'
import { useMenuPersonal } from '@/lib/layout/useMenuPersonal'
import { cn } from '@/lib/utils'

/**
 * «EDITAR MENÚ» DESDE EL INICIO: abre el mismo editor que la barra lateral (components/layout/EditorDelMenu.tsx). Al guardar, la barra cambia al momento (aviso por
 * `window`) y el Inicio se vuelve a pintar desde el servidor con las secciones nuevas.
 * `ids` son TODAS las aplicaciones del menú de esa persona (también «Inicio»), para que lo que se guarde aquí sea lo mismo que se guarda desde la barra.
 */
export function BotonEditarMenu({ ids, puesto, menu, usuarioId, className }: { ids: readonly string[]; puesto: string | null | undefined; menu: MenuPersonal | null; usuarioId: string; className?: string }) {
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const apps = useMemo(() => ids.map((id) => getAppById(id)).filter((a): a is AppConfig => Boolean(a)), [ids])
  const { menu: actual, guardar } = useMenuPersonal(usuarioId, menu)
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--ls-linea)] px-3 text-[12px] font-semibold text-[var(--ls-t2)] transition-colors hover:border-[var(--ls-linea2)] hover:bg-[color-mix(in_srgb,var(--ls-t1)_6%,transparent)] hover:text-[var(--ls-t1)]',
          className,
        )}
        title="Ordenar el menú arrastrando, crear grupos y elegir colores"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden />
        Editar menú
      </button>
      <EditorDelMenu
        abierto={abierto}
        onCambio={setAbierto}
        apps={apps}
        puesto={puesto}
        menu={actual}
        onGuardar={async (m) => {
          await guardar(m)
          router.refresh()
        }}
      />
    </>
  )
}

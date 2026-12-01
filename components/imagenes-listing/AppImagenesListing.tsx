'use client'
/** IMÁGENES DE LISTING · la app: la lista de productos o el editor de uno (?p=<id>, para que se pueda volver y compartir el enlace) */
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { EditorDeListing } from './EditorDeListing'
import { ListaDeProyectos } from './ListaDeProyectos'

export function AppImagenesListing() {
  const router = useRouter()
  const ruta = usePathname()
  const params = useSearchParams()
  const id = params.get('p')
  const abrir = (p: string | null) => router.push(p ? `${ruta}?p=${p}` : ruta)
  return id ? <EditorDeListing key={id} id={id} onVolver={() => abrir(null)} /> : <ListaDeProyectos onAbrir={(p) => abrir(p)} />
}

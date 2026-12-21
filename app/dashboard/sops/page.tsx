import { cookies } from 'next/headers'
import { AppSops, type Vista } from '@/components/sops/AppSops'
import { COOKIE_DE_HOJA, hojaDeCookie } from '@/components/sops/hoja-comun'
import { GLOSARIO } from '@/lib/sops/glosario'
import { AREAS, MANUALES, manualPorId } from '@/lib/sops/manuales'
import { exigirEquipo } from '@/lib/sops/servidor'
import { indiceDeBusqueda, minutosDe, seccionesDe } from '@/lib/sops/texto'

/**
 * /dashboard/sops — SOP'S (Herramientas Agencia, 21 dic 2026): los manuales del equipo y el glosario. Lo lee todo el equipo, sin casilla
 * (lib/sops/acceso.ts). El contenido vive en lib/sops/contenido, en el repositorio: no hay tabla ni migración.
 */
export const dynamic = 'force-dynamic'

const RESUMENES = MANUALES.map((m) => ({
  id: m.id, area: m.area, titulo: m.titulo, corto: m.corto, entradilla: m.entradilla, para: m.para, version: m.version, portada: m.portada,
  min: minutosDe(seccionesDe(m)),
  partes: m.partes.map((p) => ({ titulo: p.titulo, sub: p.sub, min: minutosDe(p.s), s: p.s.map((s) => ({ id: s.id, n: s.n ?? '', titulo: s.titulo, min: minutosDe([s]) })) })),
}))
const FICHAS = indiceDeBusqueda(MANUALES)
const seccion = (ref: string) => { const [m, s] = ref.split('/'); const manual = manualPorId(m); const x = manual && seccionesDe(manual).find((y) => y.id === s); return manual && x ? { manual, x } : null }
const DONDE = Object.fromEntries([...new Set(GLOSARIO.flatMap((t) => t.ver ?? []))].flatMap((ref) => { const r = seccion(ref); return r ? [[ref, `${r.manual.corto}, sección ${r.x.n}: ${r.x.titulo}`]] : [] }))

export default async function PaginaDeSops({ searchParams }: { searchParams: { v?: string } }) {
  await exigirEquipo()
  const vista: Vista = searchParams.v === 'glosario' ? 'glosario' : 'manuales'
  const hoja = hojaDeCookie(cookies().get(COOKIE_DE_HOJA)?.value)
  return <AppSops inicial={vista} areas={AREAS} manuales={RESUMENES} fichas={FICHAS} donde={DONDE} hoja={hoja} />
}

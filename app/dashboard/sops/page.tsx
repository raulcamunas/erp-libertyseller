import { jugadorDeLaSala } from '@/lib/juegos/jugadores'
import { AppSops, type PasoListo, type Vista } from '@/components/sops/AppSops'
import { CAMINOS } from '@/lib/sops/empezar'
import { GLOSARIO } from '@/lib/sops/glosario'
import { gruposDeHerramientas } from '@/lib/sops/herramientas'
import { AREAS, MANUALES, manualPorId } from '@/lib/sops/manuales'
import { exigirEquipo, susApps } from '@/lib/sops/servidor'
import { indiceDeBusqueda, minutosDe, seccionesDe } from '@/lib/sops/texto'

/**
 * /dashboard/sops — SOP'S (Herramientas Agencia, 21 dic 2026): los manuales del equipo, el glosario y para qué sirve cada herramienta. Lo lee todo el equipo, sin casilla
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
const paso = (ref: string): PasoListo[] => {
  if (ref === 'glosario') return [{ texto: 'El glosario, para tenerlo a mano', sub: `${GLOSARIO.length} palabras`, href: '/dashboard/sops?v=glosario' }]
  if (ref === 'herramientas') return [{ texto: 'Para qué sirve cada herramienta', sub: 'ERP', href: '/dashboard/sops?v=herramientas' }]
  const r = seccion(ref)
  return r ? [{ texto: r.x.titulo, sub: `${minutosDe([r.x])} min`, href: `/dashboard/sops/${r.manual.id}?s=${r.x.id}` }] : []
}
const LISTOS = CAMINOS.map((c) => ({ ...c, pasos: c.pasos.flatMap(paso) }))

export default async function PaginaDeSops({ searchParams }: { searchParams: { v?: string } }) {
  const quien = await exigirEquipo()
  const tiene = await susApps(quien)
  // Los Juegos solo existen para quien juega (lib/juegos/jugadores.ts) y las de un cliente concreto, para quien las tiene
  const seCuenta = (grupo: string, id: string) => (id !== 'juegos' || jugadorDeLaSala(quien.user.id) !== null) && (grupo !== 'herramientas-entrais' || tiene.includes(id))
  const grupos = gruposDeHerramientas(quien.perfil.role === 'admin').map((g) => ({ ...g, ids: g.ids.filter((id) => seCuenta(g.id, id)) })).filter((g) => g.ids.length > 0)
  const vista: Vista = searchParams.v === 'glosario' || searchParams.v === 'herramientas' ? searchParams.v : 'manuales'
  return <AppSops inicial={vista} areas={AREAS} manuales={RESUMENES} fichas={FICHAS} grupos={grupos} tiene={tiene} caminos={LISTOS} donde={DONDE} />
}

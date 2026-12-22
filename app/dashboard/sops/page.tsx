import { cookies } from 'next/headers'
import { AppSops, type Vista } from '@/components/sops/AppSops'
import { COOKIE_DE_HOJA, hojaDeCookie } from '@/components/sops/hoja-comun'
import { GLOSARIO } from '@/lib/sops/glosario'
import { AREAS, MANUALES, manualPorId } from '@/lib/sops/manuales'
import { esAdminDeSops, leerBloqueos } from '@/lib/sops/bloqueos'
import { cuantasDe } from '@/lib/sops/examen'
import { examenDe } from '@/lib/sops/examenes'
import { misNotas, panelDeExamenes } from '@/lib/sops/examenes-servidor'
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
const TITULO_DE_SECCION = new Map(MANUALES.flatMap((m) => seccionesDe(m).map((s) => [`${m.id}/${s.id}`, `sección ${s.n}: ${s.titulo}`] as const)))
const CON_EXAMEN = MANUALES.filter((m) => examenDe(m.id)).map((m) => ({ id: m.id, corto: m.corto }))
const DONDE = Object.fromEntries([...new Set(GLOSARIO.flatMap((t) => t.ver ?? []))].flatMap((ref) => { const r = seccion(ref); return r ? [[ref, `${r.manual.corto}, sección ${r.x.n}: ${r.x.titulo}`]] : [] }))

export default async function PaginaDeSops({ searchParams }: { searchParams: { v?: string } }) {
  const { user, perfil } = await exigirEquipo()
  const vista: Vista = searchParams.v === 'glosario' || searchParams.v === 'examenes' ? searchParams.v : 'manuales'
  const hoja = hojaDeCookie(cookies().get(COOKIE_DE_HOJA)?.value)
  // Los bloqueados (lib/sops/bloqueos.ts): el equipo los ve en gris y no los encuentra en el buscador ni en el glosario; un administrador, todo
  const esAdmin = esAdminDeSops(perfil.role)
  const [{ bloqueos }, notas, examenes] = await Promise.all([leerBloqueos(), misNotas(user.id), esAdmin ? panelDeExamenes() : null])
  const manuales = RESUMENES.map((m) => {
    const e = examenDe(m.id)
    return { ...m, bloqueo: bloqueos[m.id] ?? null, examen: e ? { preguntas: cuantasDe(e), nota: notas[m.id] ?? null } : null }
  })
  const fichas = esAdmin ? FICHAS : FICHAS.filter((f) => !bloqueos[f.manual])
  const donde = esAdmin ? DONDE : Object.fromEntries(Object.entries(DONDE).filter(([ref]) => !bloqueos[ref.split('/')[0]]))
  return <AppSops inicial={vista} areas={AREAS} manuales={manuales} fichas={fichas} donde={donde} hoja={hoja} esAdmin={esAdmin} examenes={examenes && {
    migracion407: examenes.migracion407,
    manuales: CON_EXAMEN,
    panel: { ...examenes.panel, preguntas: examenes.panel.preguntas.map((q) => ({ ...q, donde: TITULO_DE_SECCION.get(`${q.manual}/${q.seccion}`) ?? '' })) },
  }} />
}

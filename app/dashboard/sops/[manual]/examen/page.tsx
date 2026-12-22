import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { COOKIE_DE_HOJA, hojaDeCookie } from '@/components/sops/hoja-comun'
import { EnRevision } from '@/components/sops/EnRevision'
import { ExamenDeManual } from '@/components/sops/ExamenDeManual'
import { esAdminDeSops, leerBloqueos } from '@/lib/sops/bloqueos'
import { cuantasDe, hacenFalta, prepararExamen } from '@/lib/sops/examen'
import { examenDe } from '@/lib/sops/examenes'
import { misNotas } from '@/lib/sops/examenes-servidor'
import { manualPorId } from '@/lib/sops/manuales'
import { exigirEquipo } from '@/lib/sops/servidor'

/** /dashboard/sops/ppc/examen — el examen del final de un manual. Cada vez que se abre (o se repite) salen otras preguntas y en otro orden */
export const dynamic = 'force-dynamic'

export default async function PaginaDeExamen({ params }: { params: { manual: string } }) {
  const { user, perfil } = await exigirEquipo()
  const manual = manualPorId(params.manual)
  if (!manual) redirect('/dashboard/sops')
  const examen = examenDe(manual.id)
  if (!examen) redirect(`/dashboard/sops/${manual.id}`)
  const hoja = hojaDeCookie(cookies().get(COOKIE_DE_HOJA)?.value)
  if (!esAdminDeSops(perfil.role) && (await leerBloqueos()).bloqueos[manual.id]) return <EnRevision titulo={manual.titulo} hoja={hoja ?? 'oscuro'} />
  const nota = (await misNotas(user.id))[manual.id] ?? null
  return (
    <ExamenDeManual
      key={randomUUID()}
      manual={{ id: manual.id, titulo: manual.titulo, corto: manual.corto }}
      preguntas={prepararExamen(examen)}
      hacenFalta={hacenFalta(cuantasDe(examen))}
      nota={nota}
      hoja={hoja}
    />
  )
}

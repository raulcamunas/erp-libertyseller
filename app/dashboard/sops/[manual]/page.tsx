import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { COOKIE_DE_HOJA } from '@/components/sops/Hoja'
import { LectorDeManual } from '@/components/sops/LectorDeManual'
import { apps } from '@/lib/config/apps'
import { manualPorId } from '@/lib/sops/manuales'
import { exigirEquipo, manualListo, susApps } from '@/lib/sops/servidor'
import { seccionesDe } from '@/lib/sops/texto'

/** /dashboard/sops/ppc?s=auto — un manual, abierto por una sección. El manual entero viaja de una vez: pasar de sección no pide nada al servidor */
export const dynamic = 'force-dynamic'

export default async function PaginaDeManual({ params, searchParams }: { params: { manual: string }; searchParams: { s?: string } }) {
  const quien = await exigirEquipo()
  const crudo = manualPorId(params.manual)
  if (!crudo) redirect('/dashboard/sops')
  const { manual, capturas } = manualListo(crudo)
  const secciones = seccionesDe(manual)
  const inicial = secciones.some((s) => s.id === searchParams.s) ? (searchParams.s as string) : secciones[0].id
  const suApp = apps.find((a) => a.id === manual.app)
  const tiene = suApp ? (await susApps(quien)).includes(suApp.id) : false
  const hoja = cookies().get(COOKIE_DE_HOJA)?.value === 'oscuro' ? 'oscuro' : 'papel'
  return <LectorDeManual key={manual.id} manual={manual} capturas={capturas} inicial={inicial} hoja={hoja} app={suApp && tiene ? { nombre: suApp.nombreCorto ?? suApp.name, ruta: suApp.route } : null} />
}

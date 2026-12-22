import Link from 'next/link'
import { ArrowLeft, Lock } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import { claseDeHoja, type Hoja } from './hoja-comun'

/** Un manual bloqueado, para quien no es administrador: lo están revisando y vuelve en cuanto acaben */
export function EnRevision({ titulo, hoja }: { titulo: string; hoja: Hoja }) {
  return (
    <div className={`sop pb-16 ${claseDeHoja(hoja)}`}>
      <div className="sop-cabecera sop-entra mx-auto mt-6 max-w-[620px] text-center">
        <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)]"><Lock className="h-5 w-5 text-[var(--ls-acc)]" /></span>
        <p className="sop-rotulo mt-5">En revisión</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-[1.2] tracking-[-0.03em] text-[var(--ls-t1)] [text-wrap:balance]">{titulo}</h1>
        <p className="mx-auto mt-3 max-w-[460px] text-[15px] leading-[1.6] text-[var(--ls-t2)]">Lo estamos revisando y ahora mismo no se puede abrir. Vuelve a estar disponible en cuanto acabemos.</p>
        <div className="mt-6 flex justify-center"><Boton asChild icono={ArrowLeft}><Link href="/dashboard/sops">Volver a los SOP&apos;s</Link></Boton></div>
      </div>
    </div>
  )
}

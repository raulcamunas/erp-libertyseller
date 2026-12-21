import { cookies } from 'next/headers'
import { Esqueleto, EsqueletoTexto } from '@/components/ui-ls'
import { claseDeHoja, COOKIE_DE_HOJA, hojaDeCookie } from '@/components/sops/hoja-comun'

/** Mientras carga, la misma hoja que luego se va a ver (sops.css): así no hay un salto de un color a otro */
export default function CargandoSops() {
  return (
    <div role="status" aria-label="Cargando" className={`sop ${claseDeHoja(hojaDeCookie(cookies().get(COOKIE_DE_HOJA)?.value) ?? 'oscuro')}`}>
      <Esqueleto className="h-3 w-48" /><Esqueleto className="mt-4 h-9 w-[28rem] max-w-[80vw]" /><Esqueleto className="mt-3 h-3 w-64" />
      <div className="mt-10 lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-12">
        <EsqueletoTexto lineas={9} className="hidden gap-4 lg:flex" />
        <div className="max-w-[760px]"><Esqueleto className="h-10 w-4/5" /><EsqueletoTexto lineas={5} className="mt-8 gap-3" /><EsqueletoTexto lineas={4} className="mt-8 gap-3" /></div>
      </div>
    </div>
  )
}

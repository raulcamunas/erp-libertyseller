import { Esqueleto, EsqueletoTexto } from '@/components/ui-ls'

export default function CargandoSops() {
  return (
    <div role="status" aria-label="Cargando">
      <div className="mb-8 flex items-center gap-4"><Esqueleto className="h-11 w-11 rounded-[12px]" /><div><Esqueleto className="h-5 w-56" /><Esqueleto className="mt-2.5 h-3 w-80 max-w-[60vw]" /></div></div>
      <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-16">
        <EsqueletoTexto lineas={9} className="hidden gap-4 lg:flex" />
        <div className="max-w-[700px]"><Esqueleto className="h-9 w-4/5" /><EsqueletoTexto lineas={5} className="mt-8 gap-3" /><EsqueletoTexto lineas={4} className="mt-8 gap-3" /></div>
      </div>
    </div>
  )
}

'use client'
/**
 * IMÁGENES DE LISTING · LOS PRODUCTOS: uno por listing que se diseña. Crear uno pide solo el nombre (lo demás se añade en el editor).
 */
import { useEffect, useState } from 'react'
import { ImagePlus, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Boton, CabeceraDeModulo, EstadoVacio, EsqueletoTarjeta, Insignia, PanelLateral, haceCuanto } from '@/components/ui-ls'
import type { KitDeMarca, ResumenDeProyecto } from '@/lib/imagenes-listing/tipos'
import { Campo, CLASE_CAMPO, dolares } from './piezas'

const ESTADO: Record<ResumenDeProyecto['plan'], { texto: string; tono: 'gris' | 'ambar' | 'verde' | 'rojo' }> = {
  sin: { texto: 'Sin crear', tono: 'gris' },
  generando: { texto: 'La IA está trabajando', tono: 'ambar' },
  listo: { texto: 'Listo para editar', tono: 'verde' },
  error: { texto: 'Falló', tono: 'rojo' },
}

export function ListaDeProyectos({ onAbrir }: { onAbrir: (id: string) => void }) {
  const [proyectos, setProyectos] = useState<ResumenDeProyecto[] | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [form, setForm] = useState({ nombre: '', marca: '', notas: '', kitId: '' })
  const [kits, setKits] = useState<KitDeMarca[]>([])
  const [creando, setCreando] = useState(false)

  useEffect(() => {
    fetch('/api/imagenes-listing/kits', { cache: 'no-store' }).then((r) => r.json()).then((j) => setKits(j.kits ?? [])).catch(() => undefined)
    fetch('/api/imagenes-listing', { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json()
        if (!r.ok) throw new Error(j.error ?? 'No se ha podido leer')
        setProyectos(j.proyectos)
      })
      .catch((e) => { toast.error((e as Error).message); setProyectos([]) })
  }, [])

  const crear = async () => {
    setCreando(true)
    try {
      const r = await fetch('/api/imagenes-listing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, kitId: form.kitId || null }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error ?? 'No se ha podido crear')
      onAbrir(j.proyecto.id)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setCreando(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1280px]">
      <CabeceraDeModulo icono={ImagePlus} acento="marca" titulo="Imágenes de listing"
        subtitulo="Las 7 fotos del listing y las 4 de A+ de un producto: la IA hace los textos y las escenas, y tú lo ajustas todo en el editor sin gastar más."
        acciones={<Boton variante="primario" icono={Plus} onClick={() => setNuevo(true)}>Nuevo producto</Boton>} />

      {!proyectos ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <EsqueletoTarjeta key={i} />)}</div>
      ) : proyectos.length === 0 ? (
        <EstadoVacio className="mt-8" icono={Sparkles} titulo="Aún no hay ningún producto"
          descripcion="Crea uno, suelta sus fotos (todas las que tengas) y pega lo que sepas de él: descripción, ficha, manual… La IA prepara el listing en unos minutos."
          accion={{ texto: 'Nuevo producto', onClick: () => setNuevo(true), icono: Plus }} />
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {proyectos.map((p, i) => (
            <button key={p.id} type="button" onClick={() => onAbrir(p.id)} style={{ ['--ls-i' as string]: Math.min(i, 12) }}
              className="ls-aparecer ls-elevar group overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] text-left shadow-[var(--ls-sombra-1)]">
              <div className="flex aspect-[4/3] items-center justify-center bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.portada ? <img src={p.portada} alt="" className="max-h-full max-w-full object-contain transition group-hover:scale-[1.03]" /> : <ImagePlus size={36} className="text-neutral-300" />}
              </div>
              <div className="space-y-1.5 p-3.5">
                <p className="truncate text-[14px] font-semibold text-[var(--ls-t1)]">{p.nombre}</p>
                <p className="truncate text-[12px] text-[var(--ls-t3)]">{p.marca || 'Sin marca'} · {p.fotos} {p.fotos === 1 ? 'foto' : 'fotos'} · {dolares(p.coste)}</p>
                <div className="flex items-center justify-between gap-2">
                  <Insignia tono={ESTADO[p.plan].tono} variante="suave" vivo={p.plan === 'generando'}>{ESTADO[p.plan].texto}</Insignia>
                  <span className="text-[11px] text-[var(--ls-t4)]">{haceCuanto(p.actualizado)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <PanelLateral abierto={nuevo} onCambio={setNuevo} titulo="Nuevo producto" descripcion="Las fotos se suben en el siguiente paso." icono={ImagePlus} acento="marca"
        pie={<Boton variante="primario" icono={Plus} cargando={creando} disabled={!form.nombre.trim()} onClick={() => void crear()} className="w-full justify-center">Crear y subir fotos</Boton>}>
        <div className="space-y-4">
          <Campo etiqueta="Nombre del producto"><input autoFocus className={CLASE_CAMPO} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Castañuelas de madera profesionales" maxLength={140} /></Campo>
          {kits.length > 0 && (
            <Campo etiqueta="Kit de marca del cliente (opcional)" ayuda="Sale ya con su tipografía, colores, logo y ambiente.">
              <select className={CLASE_CAMPO} value={form.kitId} onChange={(e) => { const k = kits.find((x) => x.id === e.target.value); setForm({ ...form, kitId: e.target.value, marca: form.marca || k?.marca || '' }) }}>
                <option value="">Sin kit</option>
                {kits.map((k) => <option key={k.id} value={k.id}>{k.nombre}</option>)}
              </select>
            </Campo>
          )}
          <Campo etiqueta="Marca con la que se vende" ayuda="Si la que lleva impresa es de otro fabricante, manda esta."><input className={CLASE_CAMPO} value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })} placeholder="Qbano" maxLength={80} /></Campo>
          <Campo etiqueta="Lo que sabemos del producto (opcional)" ayuda="Descripción, ficha, manual, medidas… Se puede completar luego.">
            <textarea className={`${CLASE_CAMPO} min-h-[160px] resize-y`} value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} maxLength={60_000} />
          </Campo>
        </div>
      </PanelLateral>
    </div>
  )
}

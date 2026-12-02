'use client'
/**
 * IMÁGENES DE LISTING · EL PRODUCTO: el banco de fotos (todas las que haya: la IA las usa de referencia), lo que se sabe de él (descripción, ficha,
 * manual…: se pega o se sueltan .txt) y los botones de la IA, con lo que cuestan.
 */
import { useRef, useState, type DragEvent } from 'react'
import { CheckCircle2, CircleDashed, FileText, ImagePlus, Loader2, Scissors, Sparkles, Trash2, TriangleAlert, Wand2 } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import type { EstadoDeEscena, Plan, ProyectoCompleto } from '@/lib/imagenes-listing/tipos'
import { Campo, CLASE_CAMPO, Interruptor, Seccion, dolares } from './piezas'
import { errorLegible } from './PanelImagen'

const ESTUDIO = 'linear-gradient(45deg, #eee 25%, transparent 25%, transparent 75%, #eee 75%), linear-gradient(45deg, #eee 25%, #fff 25%, #fff 75%, #eee 75%)'
const TIPOS: Record<string, string> = { producto: 'Producto', accesorio: 'Accesorio', envase: 'Envase', texto: 'Texto / ficha', otro: 'Otra' }

function Paso({ texto, estado, detalle }: { texto: string; estado: 'hecho' | 'en-curso' | 'pendiente' | 'error' | 'revisar'; detalle?: string }) {
  const icono = {
    hecho: <CheckCircle2 size={16} className="text-[var(--ls-e-verde)]" />,
    revisar: <TriangleAlert size={16} className="text-[var(--ls-e-ambar)]" />,
    'en-curso': <Loader2 size={16} className="animate-spin text-[var(--ls-acc-graf)]" />,
    pendiente: <CircleDashed size={16} className="text-[var(--ls-t4)]" />,
    error: <TriangleAlert size={16} className="text-[var(--ls-e-rojo)]" />,
  }[estado]
  return (
    <li className="flex items-start gap-2 py-1 text-[13px]">
      <span className="mt-px">{icono}</span>
      <span className="min-w-0"><span className="text-[var(--ls-t1)]">{texto}</span>{detalle && <span className="block text-[11.5px] text-[var(--ls-t4)]">{detalle}</span>}</span>
    </li>
  )
}

const estadoEscena = (e?: EstadoDeEscena): 'hecho' | 'en-curso' | 'pendiente' | 'error' | 'revisar' =>
  !e ? 'pendiente' : e.estado === 'generando' ? 'en-curso' : e.estado === 'error' ? 'error' : e.paraRevision ? 'revisar' : 'hecho'

export function Progreso({ datos }: { datos: ProyectoCompleto }) {
  const pl = datos.proyecto.plan
  const e = datos.escenas
  const extras = Object.keys(e).filter((k) => k.startsWith('render-'))
  return (
    <ul>
      <Paso texto="Textos, identidad y escenas (el plan)" estado={pl.estado === 'listo' ? 'hecho' : pl.estado === 'generando' ? 'en-curso' : pl.estado === 'error' ? 'error' : 'pendiente'} detalle={pl.error} />
      <Paso texto="Render de estudio de la foto principal" estado={estadoEscena(e.render)} detalle={e.render?.estado === 'lista' && !e.render.aprobado ? 'No aprobado: se usa la foto real (puedes activarlo tú)' : e.render?.estado === 'error' ? errorLegible(e.render.error, e.render.intentos.length > 0) : undefined} />
      {extras.map((k) => <Paso key={k} texto="Render de lo que va al lado" estado={estadoEscena(e[k])} />)}
      <Paso texto="Escena del beneficio" estado={estadoEscena(e.foto2)} detalle={e.foto2?.estado === 'error' ? errorLegible(e.foto2.error, e.foto2.intentos.length > 0) : undefined} />
      <Paso texto="Escena de uso real" estado={estadoEscena(e.foto4)} detalle={e.foto4?.estado === 'error' ? errorLegible(e.foto4.error, e.foto4.intentos.length > 0) : undefined} />
      <Paso texto="Los tres pasos de uso" estado={estadoEscena(e.pasos)} detalle={e.pasos?.estado === 'error' ? errorLegible(e.pasos.error, e.pasos.intentos.length > 0) : undefined} />
      <Paso texto="La alternativa barata (comparativa)" estado={estadoEscena(e.generico)} />
    </ul>
  )
}

export interface InfoDelProducto {
  nombre: string
  marca: string
  notas: string
  asin: string
  busquedas: string
  sinPersonas: boolean
}

export function PanelProducto({ datos, enlaces, plan, info, onInfo, onSubir, subiendo, onQuitarFoto, onRecortarFoto, recortando, onGenerar, generando, onBorrar }: {
  datos: ProyectoCompleto
  enlaces: Record<string, string>
  plan: Plan | null
  info: InfoDelProducto
  onInfo: (i: InfoDelProducto) => void
  onSubir: (archivos: File[]) => void
  subiendo: { hecho: number; total: number } | null
  onQuitarFoto: (id: string) => void
  /** Volver a quitarle el fondo con el recorte de ahora (las fotos subidas antes del 2 dic 2026) */
  onRecortarFoto: (id: string) => void
  recortando: string | null
  onGenerar: (que: 'todo' | 'textos' | 'escenas') => Promise<void>
  generando: boolean
  onBorrar: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [encima, setEncima] = useState(false)
  const [lanzando, setLanzando] = useState<string | null>(null)
  const fotos = datos.proyecto.fotos
  const tieneplan = datos.proyecto.plan.estado === 'listo' && !!plan

  const soltar = async (archivos: File[]) => {
    const textos = archivos.filter((f) => /\.(txt|md|csv|json|tsv)$/i.test(f.name) || f.type.startsWith('text/'))
    const imagenes = archivos.filter((f) => !textos.includes(f) && (f.type.startsWith('image/') || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name)))
    if (textos.length) {
      const partes = await Promise.all(textos.map(async (f) => `\n\n--- ${f.name} ---\n${(await f.text()).slice(0, 30_000)}`))
      onInfo({ ...info, notas: (info.notas + partes.join('')).slice(0, 60_000) })
    }
    if (imagenes.length) onSubir(imagenes)
  }
  const alSoltar = (e: DragEvent) => {
    e.preventDefault()
    setEncima(false)
    void soltar([...e.dataTransfer.files])
  }
  const lanzar = async (que: 'todo' | 'textos' | 'escenas') => {
    setLanzando(que)
    try { await onGenerar(que) } finally { setLanzando(null) }
  }

  return (
    <div onDragOver={(e) => { e.preventDefault(); setEncima(true) }} onDragLeave={() => setEncima(false)} onDrop={alSoltar}>
      <Seccion titulo="El producto">
        <div className="space-y-3">
          <Campo etiqueta="Nombre"><input className={CLASE_CAMPO} value={info.nombre} onChange={(e) => onInfo({ ...info, nombre: e.target.value })} maxLength={140} /></Campo>
          <Campo etiqueta="Marca con la que se vende" ayuda="Manda sobre la que lleve impresa el producto (de otro fabricante, por ejemplo).">
            <input className={CLASE_CAMPO} value={info.marca} onChange={(e) => onInfo({ ...info, marca: e.target.value })} maxLength={80} placeholder="Qbano, Montevalle…" />
          </Campo>
        </div>
      </Seccion>

      <Seccion titulo={`Banco de fotos · ${fotos.length}`} ayuda="Suelta todas las que tengas: del producto, de cada pieza, de la caja, de la ficha. La IA las usa de referencia y el fondo blanco se quita solo.">
        <button type="button" onClick={() => input.current?.click()}
          className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed px-4 py-6 text-center transition ${encima ? 'border-[var(--ls-acc-graf)] bg-[var(--ls-sel)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] hover:bg-[var(--ls-sup3)]'}`}>
          {subiendo ? <Loader2 size={22} className="animate-spin text-[var(--ls-acc-graf)]" /> : <ImagePlus size={22} className="text-[var(--ls-t3)]" />}
          <span className="text-[13px] font-medium text-[var(--ls-t1)]">{subiendo ? `Preparando y subiendo ${subiendo.hecho} de ${subiendo.total}…` : 'Arrastra fotos y textos aquí, o pulsa para elegir'}</span>
          <span className="text-[11.5px] text-[var(--ls-t4)]">JPG, PNG o WebP · .txt / .md con descripciones o manuales</span>
        </button>
        <input ref={input} type="file" multiple accept="image/*,.txt,.md,.csv,.tsv,.json" className="hidden" onChange={(e) => { void soltar([...(e.target.files ?? [])]); e.target.value = '' }} />
        {fotos.length > 0 && (
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {fotos.map((f) => {
              const info2 = plan?.fotos.find((x) => x.archivo === f.id || x.archivo.includes(f.id))
              return (
                <div key={f.id} className="group relative overflow-hidden rounded-[10px] border border-[var(--ls-linea)]" style={{ backgroundImage: ESTUDIO, backgroundSize: '14px 14px', backgroundPosition: '0 0, 7px 7px' }} title={info2?.que_muestra ?? f.nombre}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={enlaces[f.rutaRecorte]} alt={f.nombre} className="aspect-square w-full object-contain p-1" loading="lazy" />
                  {info2 && <span className="absolute bottom-1 left-1 rounded-full bg-black/65 px-1.5 text-[9.5px] font-semibold text-white">{TIPOS[info2.tipo] ?? info2.tipo}</span>}
                  {!f.recortada && <span className="absolute left-1 top-1 rounded-full bg-black/55 px-1.5 text-[9.5px] text-white" title="No tenía fondo blanco: se usa entera">entera</span>}
                  <button type="button" aria-label={`Quitar ${f.nombre}`} onClick={() => onQuitarFoto(f.id)} className="absolute right-1 top-1 hidden rounded-full bg-black/70 p-1 text-white group-hover:block"><Trash2 size={12} /></button>
                  {recortando === f.id ? (
                    <span className="absolute right-1 top-8 rounded-full bg-black/70 p-1 text-white"><Loader2 size={12} className="animate-spin" /></span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Volver a quitar el fondo de ${f.nombre}`}
                      title="Volver a quitar el fondo (si se ha comido parte del producto)"
                      disabled={recortando !== null}
                      onClick={() => onRecortarFoto(f.id)}
                      className="absolute right-1 top-8 hidden rounded-full bg-black/70 p-1 text-white group-hover:block disabled:opacity-50"
                    >
                      <Scissors size={12} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Seccion>

      <Seccion titulo="Lo que sabemos del producto" ayuda="Descripción, ficha de Amazon, manual, medidas, para quién es, qué lo hace mejor… Cuanto más, mejores textos. También puedes soltar aquí archivos .txt.">
        <textarea className={`${CLASE_CAMPO} min-h-[220px] resize-y font-[450] leading-relaxed`} value={info.notas} onChange={(e) => onInfo({ ...info, notas: e.target.value })} placeholder="Pega aquí todo lo que tengas del producto…" maxLength={60_000} />
        <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ls-t4)]"><FileText size={12} /> {info.notas.length.toLocaleString('es-ES')} caracteres</p>
      </Seccion>

      <Seccion titulo="Para que escriba mejor y gaste menos">
        <div className="space-y-3">
          <Campo etiqueta="ASIN en Amazon (opcional)" ayuda="Si ya se vende y SEO tiene sus datos, la IA usa las búsquedas reales de los compradores (Brand Analytics).">
            <input className={`${CLASE_CAMPO} uppercase`} value={info.asin} onChange={(e) => onInfo({ ...info, asin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) })} placeholder="B0XXXXXXXX" />
          </Campo>
          <Campo etiqueta="Búsquedas importantes (opcional)" ayuda="Una por línea: las palabras con las que el comprador lo busca. Van a los titulares y textos.">
            <textarea className={`${CLASE_CAMPO} min-h-[70px] resize-y`} value={info.busquedas} onChange={(e) => onInfo({ ...info, busquedas: e.target.value })} placeholder={'chaira de afilar\nafilador de cuchillos profesional'} maxLength={3000} />
          </Campo>
          <Interruptor activo={info.sinPersonas} onCambio={(v) => onInfo({ ...info, sinPersonas: v })} texto="Escenas sin personas" detalle="Para productos difíciles de sujetar (cuchillos, herramientas, instrumentos…): más baratas y sin manos raras." />
        </div>
      </Seccion>

      <Seccion titulo="Crear con IA" ayuda={`Llevas ${dolares(datos.coste)} en este producto.`}>
        {(generando || datos.proyecto.plan.estado !== 'sin') && <div className="mb-3"><Progreso datos={datos} /></div>}
        {!tieneplan ? (
          <div className="space-y-2">
            <Boton variante="primario" icono={Sparkles} disabled={!fotos.length || generando || !!subiendo} cargando={lanzando === 'todo'} onClick={() => lanzar('todo')} className="w-full justify-center">
              Crear el listing completo · ≈ 0,60–1,30 $
            </Boton>
            <Boton variante="secundario" icono={Wand2} disabled={!fotos.length || generando || !!subiendo} cargando={lanzando === 'textos'} onClick={() => lanzar('textos')} className="w-full justify-center">
              Solo los textos · ≈ 0,05 $
            </Boton>
            <p className="text-[11.5px] leading-snug text-[var(--ls-t4)]">Tarda de 3 a 6 minutos y sigue aunque cierres la pantalla. {!fotos.length && 'Sube antes al menos una foto.'}</p>
          </div>
        ) : (
          <div className="space-y-2">
            <Boton variante="secundario" icono={Sparkles} disabled={generando} cargando={lanzando === 'escenas'} onClick={() => lanzar('escenas')} className="w-full justify-center">
              Rehacer todas las escenas · ≈ 0,50–1,10 $
            </Boton>
            <Boton variante="fantasma" icono={Wand2} disabled={generando} cargando={lanzando === 'textos'} onClick={() => { if (window.confirm('Se escriben textos nuevos para todas las imágenes y se pierden los tuyos. ¿Seguro?')) void lanzar('textos') }} className="w-full justify-center">
              Rehacer todos los textos · ≈ 0,05 $
            </Boton>
            <p className="text-[11.5px] leading-snug text-[var(--ls-t4)]">Para cambiar una sola imagen, elígela arriba y usa su panel: es más barato.</p>
          </div>
        )}
      </Seccion>

      <div className="px-4 py-4">
        <Boton variante="peligro" tamano="sm" icono={Trash2} onClick={onBorrar}>Borrar este producto</Boton>
      </div>
    </div>
  )
}

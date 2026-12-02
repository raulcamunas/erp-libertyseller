'use client'
/**
 * IMÁGENES DE LISTING · EL PANEL DE UNA IMAGEN: sus textos (a mano, gratis), pedirle a la IA otros textos SOLO para esta imagen (≈ 1 céntimo),
 * y su escena: elegir entre los intentos, rehacerla con una indicación (lo que cuesta una escena) y, en la principal, si el render de estudio
 * sustituye a la foto real.
 */
import { useState } from 'react'
import { Check, ChevronDown, Download, EyeOff, Languages, Loader2, Palmtree, Plus, RefreshCw, RotateCcw, Sparkles, Trash2, TriangleAlert, Wand2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Boton, Insignia } from '@/components/ui-ls'
import type { DatosDeIdioma } from '@/lib/imagenes-listing/idiomas'
import { ICONOS_DISPONIBLES } from '@/lib/imagenes-listing/plan'
import type { AjustesDeImagen, EstadoDeEscena, FotoDelBanco, IdImagen, Plan } from '@/lib/imagenes-listing/tipos'
import { IconoListing } from './iconos'
import { CLASE_CAMPO, Interruptor, Seccion, dolares } from './piezas'

/** La parte del plan con los textos de cada imagen */
export const CLAVE_DE_TEXTOS: Partial<Record<IdImagen, keyof Plan>> = {
  beneficio: 'foto2', detalles: 'foto3', lifestyle: 'foto4', comparativa: 'foto5', uso: 'foto6', cierre: 'foto7', aplus1: 'aplus1', aplus2: 'aplus2', aplus3: 'aplus3', aplus4: 'aplus4',
}

/** La escena de la IA que lleva cada imagen, y lo que cuesta rehacerla (aproximado, de las pruebas del 1 dic 2026) */
export const ESCENA_DE_IMAGEN: Partial<Record<IdImagen, { clave: string; nombre: string; coste: string }>> = {
  principal: { clave: 'render', nombre: 'Render de estudio', coste: '≈ 0,15–0,35 $' },
  beneficio: { clave: 'foto2', nombre: 'Escena del beneficio', coste: '≈ 0,08–0,30 $' },
  lifestyle: { clave: 'foto4', nombre: 'Escena de uso real', coste: '≈ 0,08–0,30 $' },
  uso: { clave: 'pasos', nombre: 'Las tres viñetas de los pasos', coste: '≈ 0,10–0,25 $' },
  comparativa: { clave: 'generico', nombre: 'La alternativa barata', coste: '≈ 0,01 $' },
  aplus3: { clave: 'aplus3', nombre: 'Escena panorámica', coste: '≈ 0,08–0,25 $' },
}

const ETIQUETAS: Record<string, string> = {
  titular: 'Titular', subtitulo: 'Subtítulo', beneficios: 'Beneficios', titulo: 'Título', texto: 'Texto', icono: 'Icono', etiquetas: 'Piezas señaladas', detalle: 'Detalle',
  datos: 'Datos', valor: 'Valor', etiqueta: 'Etiqueta', claves: 'Claves', nosotros: 'Nuestro producto', ellos: 'La alternativa', filas: 'Diferencias', nuestro: 'Lo nuestro',
  suyo: 'Lo de la alternativa', pasos: 'Pasos', incluye: 'Lo que recibes', cantidad: 'Cantidad', pieza: 'Pieza', para_que: 'Para qué sirve', ideal_para: 'Ideal para',
  pilares: 'Pilares', puntos: 'Puntos', preguntas: 'Preguntas', pregunta: 'Pregunta', respuesta: 'Respuesta', linea1: 'Línea 1', linea2: 'Línea 2', linea3: 'Línea 3',
}
const LARGOS = new Set(['texto', 'subtitulo', 'detalle', 'respuesta', 'para_que'])
const FIJOS = new Set(['pasos'])
const fuera = (k: string) => k.endsWith('_en') || k === 'foto' || k === 'caja' || k === 'texto_arriba'
const vacio = (v: unknown): unknown => (typeof v === 'string' ? '' : Array.isArray(v) ? [] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'icono' ? x : k === 'caja' ? x : k === 'foto' ? x : vacio(x)])) : v)

function SelectorDeIcono({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setAbierto(!abierto)} className="flex items-center gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-1.5 text-[12.5px] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)]">
        <IconoListing nombre={valor} tam={18} color="currentColor" /> {valor} <ChevronDown size={14} />
      </button>
      {abierto && (
        <div className="mt-1.5 grid max-h-[180px] grid-cols-8 gap-1 overflow-y-auto rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-1.5">
          {ICONOS_DISPONIBLES.filter((i) => i !== 'check').map((i) => (
            <button key={i} type="button" title={i} onClick={() => { onCambio(i); setAbierto(false) }}
              className={`flex aspect-square items-center justify-center rounded-[8px] ${i === valor ? 'bg-[var(--ls-sel)] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]'}`}>
              <IconoListing nombre={i} tam={18} color="currentColor" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Un editor de textos para cualquier parte del plan: los campos de texto, los iconos y las listas (añadir y quitar). Con `soloTextos` (editando
 * otro idioma), solo los textos: las filas y los iconos son los del español.
 */
function EditorDeTextos({ valor, onCambio, ruta = '', soloTextos = false }: { valor: unknown; onCambio: (v: unknown) => void; ruta?: string; soloTextos?: boolean }) {
  if (typeof valor === 'string') {
    const clave = ruta.split('.').pop() ?? ''
    const largo = LARGOS.has(clave) || valor.length > 70
    return largo
      ? <textarea className={`${CLASE_CAMPO} min-h-[64px] resize-y`} value={valor} onChange={(e) => onCambio(e.target.value)} rows={2} />
      : <input className={CLASE_CAMPO} value={valor} onChange={(e) => onCambio(e.target.value)} />
  }
  if (Array.isArray(valor)) {
    const clave = ruta.split('.').pop() ?? ''
    const fijo = FIJOS.has(clave) || soloTextos
    return (
      <div className="space-y-2">
        {valor.map((item, i) => (
          <div key={i} className={typeof item === 'object' ? 'rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-2.5' : 'flex items-center gap-1.5'}>
            {typeof item === 'object' && (
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11.5px] font-semibold text-[var(--ls-t3)]">{String(i + 1).padStart(2, '0')}</span>
                {!fijo && valor.length > 1 && <button type="button" aria-label="Quitar" onClick={() => onCambio(valor.filter((_, k) => k !== i))} className="rounded p-1 text-[var(--ls-t4)] hover:text-[var(--ls-e-rojo)]"><Trash2 size={14} /></button>}
              </div>
            )}
            <div className={typeof item === 'object' ? '' : 'min-w-0 flex-1'}>
              <EditorDeTextos valor={item} ruta={`${ruta}.${i}`} soloTextos={soloTextos} onCambio={(v) => onCambio(valor.map((x, k) => (k === i ? v : x)))} />
            </div>
            {typeof item !== 'object' && !fijo && valor.length > 1 && <button type="button" aria-label="Quitar" onClick={() => onCambio(valor.filter((_, k) => k !== i))} className="rounded p-1 text-[var(--ls-t4)] hover:text-[var(--ls-e-rojo)]"><Trash2 size={14} /></button>}
          </div>
        ))}
        {!fijo && valor.length < 8 && valor.length > 0 && (
          <button type="button" onClick={() => onCambio([...valor, vacio(valor[valor.length - 1])])} className="flex items-center gap-1 text-[12px] font-medium text-[var(--ls-t3)] hover:text-[var(--ls-t1)]"><Plus size={14} /> Añadir</button>
        )}
      </div>
    )
  }
  if (valor && typeof valor === 'object') {
    const o = valor as Record<string, unknown>
    return (
      <div className="space-y-2.5">
        {Object.entries(o).filter(([k]) => !fuera(k) && !(soloTextos && k === 'icono')).map(([k, v]) => (
          <div key={k}>
            <span className="mb-1 block text-[12px] font-medium text-[var(--ls-t3)]">{ETIQUETAS[k] ?? k}</span>
            {k === 'icono' && typeof v === 'string'
              ? <SelectorDeIcono valor={v} onCambio={(x) => onCambio({ ...o, icono: x })} />
              : <EditorDeTextos valor={v} ruta={`${ruta}.${k}`} soloTextos={soloTextos} onCambio={(x) => onCambio({ ...o, [k]: x })} />}
          </div>
        ))}
      </div>
    )
  }
  return null
}

/** Los errores de la IA, en cristiano: qué ha pasado y qué se puede hacer */
export function errorLegible(msg: string | undefined, hayIntentos: boolean): string {
  const m = msg ?? ''
  if (/moderation_blocked|safety system|filtro de OpenAI/i.test(m)) {
    return `El filtro de seguridad de OpenAI bloqueó la imagen como «violencia» (pasa con cuchillos, armas o fuego en la mano). ${hayIntentos ? 'Puedes elegir el intento que hay o rehacerla' : 'Rehazla'} con otra indicación, por ejemplo «sin personas» o «el producto sobre la encimera».`
  }
  if (/OpenAI 5\d\d|timeout|aborted|fetch failed|ECONNRESET/i.test(m)) return 'OpenAI no respondió a tiempo. Vuelve a lanzarla.'
  if (/OpenAI 429/.test(m)) return 'OpenAI está saturado (demasiadas peticiones). Espera un minuto y vuelve a lanzarla.'
  if (/interrump/i.test(m)) return 'Se cortó porque el ERP se reinició (un despliegue). Vuelve a lanzarla.'
  return m.replace(/^OpenAI \d+: /, 'OpenAI: ').slice(0, 220)
}

const haceCuanto = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`
}

/** Una escena: sus intentos (con la nota del revisor), elegir uno y rehacerla con una indicación */
function PanelEscena({ nombre, coste, escena, enlaces, onElegir, onRehacer, render, onAprobar, extra, conPersonas, sinPersonasPorDefecto, onAmbiente }: {
  nombre: string; coste: string; escena?: EstadoDeEscena; enlaces: Record<string, string>; onElegir: (ruta: string) => void; onRehacer: (instruccion: string, sinPersonas?: boolean) => Promise<void>
  render?: boolean; onAprobar?: (v: boolean) => void; extra?: React.ReactNode
  /** La escena puede llevar personas (se ofrece hacerla sin ellas) */
  conPersonas?: boolean
  sinPersonasPorDefecto?: boolean
  /** Hay kit de marca: esta escena puede ser su ambiente */
  onAmbiente?: (ruta: string) => Promise<void>
}) {
  const [instruccion, setInstruccion] = useState('')
  const [lanzando, setLanzando] = useState(false)
  const [sinPersonas, setSinPersonas] = useState(!!sinPersonasPorDefecto)
  const [fijando, setFijando] = useState(false)
  const elegida = escena?.intentos.find((i) => i.ruta === escena.elegida)
  const generando = escena?.estado === 'generando'
  return (
    <div>
      {extra}
      {!escena && <p className="text-[12.5px] text-[var(--ls-t3)]">Aún no hay {nombre.toLowerCase()}.</p>}
      {generando && (
        <div className="mb-3 flex items-center gap-2 rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2 text-[12.5px] text-[var(--ls-t2)]">
          <Loader2 size={15} className="animate-spin" /> Generando y revisando… {haceCuanto(escena.inicio)}{escena.instruccion ? ` · «${escena.instruccion}»` : ''}
        </div>
      )}
      {escena?.estado === 'error' && <p className="mb-3 rounded-[10px] bg-[color-mix(in_srgb,var(--ls-e-rojo)_12%,transparent)] px-3 py-2 text-[12.5px] leading-snug text-[var(--ls-e-rojo)]">{errorLegible(escena.error, escena.intentos.length > 0)}</p>}
      {escena && escena.intentos.length > 0 && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {escena.intentos.map((i) => {
              const activo = i.ruta === escena.elegida
              return (
                <button key={i.ruta} type="button" onClick={() => onElegir(i.ruta)} title={i.problemas.join(' · ') || 'Sin problemas'}
                  className={`relative overflow-hidden rounded-[10px] border-2 bg-white ${activo ? 'border-[var(--ls-acc-graf)]' : 'border-transparent opacity-80 hover:opacity-100'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={enlaces[i.ruta]} alt={`Intento ${i.n}`} className="aspect-square w-full object-cover" />
                  <span className={`absolute bottom-1 left-1 rounded-full px-1.5 text-[10.5px] font-semibold ${i.ok ? 'bg-[var(--ls-e-verde)] text-black' : 'bg-black/70 text-white'}`}>
                    {i.ok ? '✓ ' : ''}{i.nota ?? '—'}{i.tipo === 'bodegon' ? ' · sin personas' : ''}
                  </span>
                  {activo && <span className="absolute right-1 top-1 rounded-full bg-[var(--ls-acc-graf)] p-0.5 text-white"><Check size={11} /></span>}
                </button>
              )
            })}
          </div>
          {elegida && elegida.problemas.length > 0 && (
            <p className="mt-2 text-[11.5px] leading-snug text-[var(--ls-t4)]"><span className="font-semibold text-[var(--ls-t3)]">El revisor vio:</span> {elegida.problemas.slice(0, 4).join(' · ')}</p>
          )}
          {escena.paraRevision && !generando && (
            <p className="mt-2 flex items-start gap-1.5 text-[12px] leading-snug text-[var(--ls-e-ambar)]"><TriangleAlert size={14} className="mt-px flex-none" /> El revisor no aprobó ningún intento: mírala tú antes de usarla.</p>
          )}
        </>
      )}
      {render && escena?.estado === 'lista' && elegida && onAprobar && (
        <div className="mt-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 py-2">
          <Interruptor activo={!!escena.aprobado} onCambio={onAprobar} texto="Usar el render en vez de la foto real" detalle={escena.aprobado ? 'Sale en la principal y en todas las que llevan el producto.' : escena.motivoRechazo ?? 'Se usa el recorte de la foto real.'} />
        </div>
      )}
      {onAmbiente && escena?.estado === 'lista' && escena.elegida && (
        <Boton tamano="sm" variante="fantasma" icono={Palmtree} cargando={fijando} className="mt-2" onClick={async () => { setFijando(true); try { await onAmbiente(escena.elegida!) } finally { setFijando(false) } }}>
          Usar como ambiente de la marca
        </Boton>
      )}
      <div className="mt-3 space-y-2">
        <textarea className={`${CLASE_CAMPO} min-h-[56px] resize-y`} rows={2} value={instruccion} onChange={(e) => setInstruccion(e.target.value)} placeholder="Qué cambiarías (opcional): «más luz», «en una cocina de madera», «que se vea la caja»…" maxLength={600} />
        {conPersonas && <Interruptor activo={sinPersonas} onCambio={setSinPersonas} texto="Sin personas" detalle="Solo el producto y su ambiente: más barato y sin manos raras." />}
        <Boton variante="secundario" icono={RefreshCw} cargando={lanzando} disabled={generando} onClick={async () => { setLanzando(true); try { await onRehacer(instruccion.trim(), conPersonas ? sinPersonas : undefined); setInstruccion('') } finally { setLanzando(false) } }}>
          {escena ? 'Rehacer' : 'Generar'} · {coste}
        </Boton>
      </div>
    </div>
  )
}

const SUGERENCIAS = ['Más corto y directo', 'Más emocional', 'Más técnico, con cifras', 'Enfocado a regalo', 'Habla al comprador de tú', 'Sin repetir palabras del titular']

export function PanelImagen({ imagen, nombre, plan, planIa, fotos, enlaces, escenas, ajustes, onPlan, onAjustes, onReescribir, onEscena, onElegir, onAprobar, onDescargar, avisos, composiciones, composicion, muestra, sinPersonas, onAmbiente, idioma, pendientesAqui = 0 }: {
  imagen: IdImagen
  nombre: string
  plan: Plan
  planIa: Plan | null
  fotos: FotoDelBanco[]
  enlaces: Record<string, string>
  escenas: Partial<Record<string, EstadoDeEscena>>
  ajustes: AjustesDeImagen
  onPlan: (p: Plan) => void
  onAjustes: (a: AjustesDeImagen) => void
  onReescribir: (instruccion: string) => Promise<void>
  onEscena: (clave: string, instruccion: string, sinPersonas?: boolean) => Promise<void>
  onElegir: (clave: string, ruta: string) => void
  onAprobar: (clave: string, aprobado: boolean) => void
  onDescargar: () => void
  /** Los avisos de calidad de esta imagen */
  avisos: string[]
  /** Las composiciones de esta imagen, la que está puesta y una miniatura de cada una */
  composiciones?: ReadonlyArray<{ id: string; nombre: string }>
  composicion?: string
  muestra: (composicion: string) => ReactNode
  /** El producto va sin personas por defecto */
  sinPersonas: boolean
  onAmbiente?: (ruta: string) => Promise<void>
  /** Editando otro idioma: sus textos (lo demás es de todos los idiomas) */
  idioma?: DatosDeIdioma | null
  /** Cuántos textos de esta imagen han cambiado en español desde que se tradujeron */
  pendientesAqui?: number
}) {
  const [pedido, setPedido] = useState('')
  const [reescribiendo, setReescribiendo] = useState(false)
  const k = CLAVE_DE_TEXTOS[imagen]
  const esc = ESCENA_DE_IMAGEN[imagen]
  const principal = fotos.find((f) => plan.foto1.principal === f.id || plan.foto1.principal.includes(f.id)) ?? fotos[0]
  const extras = new Set(plan.foto1.extras)
  const enExtras = (f: FotoDelBanco) => [...extras].some((n) => n === f.id || n.includes(f.id))

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ls-linea)] px-4 py-3">
        <h2 className="mr-auto text-[15px] font-semibold text-[var(--ls-t1)]">{nombre}</h2>
        <Boton tamano="sm" variante="fantasma" icono={ajustes.oculta ? EyeOff : Check} onClick={() => onAjustes({ ...ajustes, oculta: !ajustes.oculta })}>{ajustes.oculta ? 'Fuera de la descarga' : 'En la descarga'}</Boton>
        <Boton tamano="sm" variante="secundario" icono={Download} onClick={onDescargar}>Descargar</Boton>
      </div>

      {avisos.length > 0 && (
        <div className="mx-4 mt-3 rounded-[12px] border border-[color-mix(in_srgb,var(--ls-e-ambar)_40%,transparent)] bg-[color-mix(in_srgb,var(--ls-e-ambar)_10%,transparent)] px-3 py-2.5">
          <p className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ls-e-ambar)]"><TriangleAlert size={14} /> Antes de descargarla</p>
          <ul className="space-y-1 text-[12px] leading-snug text-[var(--ls-t2)]">{avisos.map((a) => <li key={a}>· {a}</li>)}</ul>
        </div>
      )}

      {composiciones && composiciones.length > 1 && (
        <Seccion titulo="Composición" ayuda="Gratis. Cómo se reparte esta imagen; el resto del diseño se queda.">
          <div className="grid grid-cols-3 gap-2">
            {composiciones.map((c) => {
              const activa = c.id === composicion
              return (
                <button key={c.id} type="button" onClick={() => onAjustes({ ...ajustes, composicion: c.id })}
                  className={`overflow-hidden rounded-[10px] border-2 text-left transition ${activa ? 'border-[var(--ls-acc-graf)]' : 'border-transparent opacity-85 hover:opacity-100'}`}>
                  <div className="pointer-events-none bg-white">{muestra(c.id)}</div>
                  <span className={`block truncate px-1.5 py-1 text-[11px] ${activa ? 'bg-[var(--ls-sel)] text-[var(--ls-t1)]' : 'bg-[var(--ls-sup2)] text-[var(--ls-t3)]'}`}>{c.nombre}</span>
                </button>
              )
            })}
          </div>
        </Seccion>
      )}

      {imagen === 'principal' && (
        <Seccion titulo="Fotos del producto" ayuda="Gratis: elige la foto que es el producto y las que van a su lado (la caja, un accesorio).">
          <div className="grid grid-cols-4 gap-1.5">
            {fotos.map((f) => {
              const esPrincipal = f.id === principal?.id
              const esExtra = !esPrincipal && enExtras(f)
              return (
                <div key={f.id} className={`relative overflow-hidden rounded-[10px] border-2 bg-white ${esPrincipal ? 'border-[var(--ls-acc-graf)]' : esExtra ? 'border-[var(--ls-e-azul)]' : 'border-transparent'}`}>
                  <button type="button" title="Que esta sea el producto" onClick={() => onPlan({ ...plan, foto1: { principal: f.id, extras: plan.foto1.extras.filter((n) => !(n === f.id || n.includes(f.id))) } })} className="block w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={enlaces[f.rutaRecorte]} alt={f.nombre} className="aspect-square w-full object-contain p-1" />
                  </button>
                  {!esPrincipal && (
                    <button type="button" onClick={() => onPlan({ ...plan, foto1: { ...plan.foto1, extras: esExtra ? plan.foto1.extras.filter((n) => !(n === f.id || n.includes(f.id))) : [...plan.foto1.extras, f.id].slice(-2) } })}
                      className={`absolute bottom-1 right-1 rounded-full px-1.5 text-[10px] font-semibold ${esExtra ? 'bg-[var(--ls-e-azul)] text-white' : 'bg-black/60 text-white'}`}>{esExtra ? 'Al lado ✓' : '+ al lado'}</button>
                  )}
                  {esPrincipal && <span className="absolute left-1 top-1 rounded-full bg-[var(--ls-acc-graf)] px-1.5 text-[10px] font-semibold text-white">Producto</span>}
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-[11.5px] text-[var(--ls-t4)]">Si cambias la foto del producto, rehaz el render: se hizo con la anterior.</p>
        </Seccion>
      )}

      {esc && (
        <Seccion titulo={esc.nombre} ayuda={imagen === 'aplus3' && !escenas.aplus3 ? 'Ahora usa la escena de la foto Lifestyle. Puedes generarle una propia, panorámica.' : undefined}>
          <PanelEscena nombre={esc.nombre} coste={esc.coste} escena={escenas[esc.clave]} enlaces={enlaces} render={esc.clave === 'render'}
            conPersonas={['foto2', 'foto4', 'aplus3', 'pasos'].includes(esc.clave)} sinPersonasPorDefecto={sinPersonas}
            onAmbiente={onAmbiente && ['foto2', 'foto4', 'aplus3'].includes(esc.clave) ? onAmbiente : undefined}
            onElegir={(ruta) => onElegir(esc.clave, ruta)} onRehacer={(i, sp) => onEscena(esc.clave, i, sp)} onAprobar={(v) => onAprobar(esc.clave, v)} />
          {imagen === 'principal' && plan.foto1.extras.map((n) => fotos.find((f) => n === f.id || n.includes(f.id))).filter((f): f is FotoDelBanco => !!f && f.id !== principal?.id).slice(0, 2).map((f) => (
            <div key={f.id} className="mt-4 border-t border-[var(--ls-linea)] pt-3">
              <p className="mb-2 text-[12.5px] font-semibold text-[var(--ls-t2)]">Render de «{f.nombre}»</p>
              <PanelEscena nombre="Render" coste="≈ 0,10–0,25 $" escena={escenas[`render-${f.id}`]} enlaces={enlaces} render
                onElegir={(ruta) => onElegir(`render-${f.id}`, ruta)} onRehacer={(i) => onEscena(`render-${f.id}`, i)} onAprobar={(v) => onAprobar(`render-${f.id}`, v)} />
            </div>
          ))}
        </Seccion>
      )}

      {k && idioma && (
        <div className="mx-4 mt-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5 text-[12px] leading-snug text-[var(--ls-t2)]">
          <p className="mb-0.5 flex items-center gap-1.5 font-semibold text-[var(--ls-t1)]"><Languages size={14} /> Textos en {idioma.lengua}</p>
          Retócalos aquí a mano. Fotos, escenas, iconos y diseño son los mismos en todos los idiomas. Para pedirle otros textos a la IA, cámbialos en español y
          pulsa «Traducir lo que ha cambiado».
          {pendientesAqui > 0 && <p className="mt-1.5 font-medium text-[var(--ls-e-ambar)]">{pendientesAqui === 1 ? 'Un texto de esta imagen ha cambiado' : `${pendientesAqui} textos de esta imagen han cambiado`} en español desde que se tradujo: sale en español hasta que lo traduzcas.</p>}
        </div>
      )}
      {k && (
        <>
          {!idioma && <Seccion titulo="Pedir otros textos a la IA" ayuda="Solo cambia los textos de esta imagen. ≈ 0,01 $.">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGERENCIAS.map((s) => (
                <button key={s} type="button" onClick={() => setPedido(s)} className="rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-1 text-[11.5px] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)]">{s}</button>
              ))}
            </div>
            <textarea className={`${CLASE_CAMPO} min-h-[56px] resize-y`} rows={2} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="«Habla de que no se oxida», «el titular más corto», «destaca que es artesano»…" maxLength={600} />
            <div className="mt-2">
              <Boton variante="secundario" icono={Wand2} cargando={reescribiendo} disabled={!pedido.trim()} onClick={async () => { setReescribiendo(true); try { await onReescribir(pedido.trim()); setPedido('') } finally { setReescribiendo(false) } }}>
                Reescribir con IA
              </Boton>
            </div>
          </Seccion>}
          <Seccion titulo={idioma ? `Textos en ${idioma.lengua}` : 'Textos'} ayuda="Gratis. Se ajustan solos a su hueco." acciones={planIa?.[k] ? (
            <button type="button" onClick={() => onPlan({ ...plan, [k]: planIa[k], ...(idioma && imagen === 'aplus4' ? { marca: { ...plan.marca, sello: planIa.marca.sello } } : {}) } as Plan)} className="flex items-center gap-1 text-[11.5px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]"><RotateCcw size={12} /> {idioma ? 'Los de la traducción' : 'Los de la IA'}</button>
          ) : undefined}>
            <EditorDeTextos valor={plan[k]} ruta={k} soloTextos={!!idioma} onCambio={(v) => onPlan({ ...plan, [k]: v } as Plan)} />
            {imagen === 'aplus4' && (
              <div className="mt-3">
                <span className="mb-1 block text-[12px] font-medium text-[var(--ls-t3)]">Sello</span>
                <EditorDeTextos valor={plan.marca.sello} ruta="sello" soloTextos={!!idioma} onCambio={(v) => onPlan({ ...plan, marca: { ...plan.marca, sello: v as Plan['marca']['sello'] } })} />
              </div>
            )}
          </Seccion>
        </>
      )}

      {imagen === 'principal' && (
        <Seccion titulo="La foto principal">
          <p className="text-[12.5px] leading-snug text-[var(--ls-t3)]">Fondo blanco puro, el producto ocupando la foto y sin textos: lo que pide Amazon. <Insignia tono="verde" variante="suave">Lista para subir</Insignia></p>
          <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t4)]"><Sparkles size={12} /> El render solo sustituye a la foto real si el revisor lo aprueba o si lo activas tú.</p>
        </Seccion>
      )}
      <p className="px-4 pb-4 text-[11px] text-[var(--ls-t4)]">Lo de la IA de imagen: {dolares(Object.values(escenas).reduce((t, e) => t + (e?.coste ?? 0), 0))} en este producto.</p>
    </div>
  )
}

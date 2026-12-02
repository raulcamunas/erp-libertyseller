'use client'
/**
 * IMÁGENES DE LISTING · EL EDITOR DE UN PRODUCTO.
 * ===============================================
 * A la izquierda, las 11 imágenes en vivo (la elegida en grande y todas en miniatura); a la derecha, tres pestañas:
 *   Imagen   — los textos de la elegida (gratis), pedirle otros a la IA (≈ 1 céntimo) y su escena (elegir intento, rehacerla con una indicación)
 *   Diseño   — tipografías, colores y estilos de cada pieza, para las 11 a la vez (gratis)
 *   Producto — el banco de fotos, lo que se sabe del producto y los botones para crear o rehacer con IA
 * Todo se guarda solo (un segundo después del último cambio). Descargar pasa por el optimizador (exportar.ts): JPEG con la calidad justa, sueltas o en ZIP.
 * Idiomas (idiomas.ts): la barra de encima de la imagen cambia los textos de TODO el editor a francés, italiano, alemán o inglés; lo que no es
 * texto (fotos, escenas, iconos, diseño) es el mismo en todos. La descarga puede llevar varios idiomas, cada uno en su carpeta del ZIP.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Download, EyeOff, ImagePlus, Languages, Loader2, Maximize2, Palette, Package, PenLine, Presentation, RefreshCw, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Boton, CabeceraDeModulo, Confirmacion, EstadoVacio, Esqueleto, Insignia, PanelLateral, Pestanas } from '@/components/ui-ls'
import { completarDiseno, enlaceDeFuentes, PAREJAS, parejaDe } from '@/lib/imagenes-listing/estilos'
import { aplicarTextos, datosDeIdioma, IDIOMAS, pendientes, separarEdicion, textosVacios, type Idioma, type IdiomaOEs, type TextosDeIdioma } from '@/lib/imagenes-listing/idiomas'
import { IMAGENES, type AjustesDeImagen, type Diseno, type IdImagen, type KitDeMarca, type Plan, type Proyecto, type ProyectoCompleto } from '@/lib/imagenes-listing/tipos'
import { cssDeFuentes, descargarBlob, esperarFuentes, formatoPeso, jpegOptimo, nombreDeArchivo, PERFILES, pintar, zip, type PerfilDePeso } from './exportar'
import { PanelDiseno } from './PanelDiseno'
import { CLAVE_DE_TEXTOS, ESCENA_DE_IMAGEN, PanelImagen } from './PanelImagen'
import { PanelProducto, type InfoDelProducto } from './PanelProducto'
import { Chips, dolares, Seccion } from './piezas'
import { COMPOSICIONES, composicionPorDefecto, TAMANOS, type Recursos } from './Plantillas'
import { prepararFoto, prepararLogo } from './procesado'
import { normalizarPlan, useRecursos } from './useRecursos'
import { Vista, type VistaRef } from './Vista'

type Pestana = 'imagen' | 'diseno' | 'producto'
type Info = InfoDelProducto

const api = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(url, { cache: 'no-store', ...init, headers: init?.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json', ...init?.headers } : init?.headers })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `Error ${r.status}`)
  return j as T
}

const nombreDeImagen = (id: IdImagen) => IMAGENES.find((i) => i.id === id)?.nombre ?? id
const archivoDeImagen = (id: IdImagen) => {
  const i = IMAGENES.findIndex((x) => x.id === id)
  const img = IMAGENES[i]
  return img.grupo === 'listing' ? `${String(i + 1).padStart(2, '0')}-${nombreDeArchivo(img.nombre)}.jpg` : `aplus-${img.id.slice(-1)}-${nombreDeArchivo(img.nombre.replace(/^A\+ \d · /, ''))}.jpg`
}

/** El ancho disponible de un elemento (para escalar la vista grande). Con ref de función: el elemento aparece después de cargar */
function useAncho<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [ancho, setAncho] = useState(0)
  const observador = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: T | null) => {
    observador.current?.disconnect()
    observador.current = null
    if (!el) return
    observador.current = new ResizeObserver(([e]) => setAncho(Math.floor(e.contentRect.width)))
    observador.current.observe(el)
  }, [])
  useEffect(() => () => observador.current?.disconnect(), [])
  return [ref, ancho]
}

/** El visor a pantalla completa: la imagen lo más grande que quepa, con flechas (y ← →) para pasar y Esc para cerrar */
function Visor({ sel, onSel, onCerrar, plan, d, r, ajustes, idioma }: { sel: IdImagen; onSel: (id: IdImagen) => void; onCerrar: () => void; plan: Plan; d: Diseno; r: Recursos; ajustes: Proyecto['imagenes']; idioma: IdiomaOEs }) {
  const [tam, setTam] = useState({ w: 0, h: 0 })
  const idx = IMAGENES.findIndex((i) => i.id === sel)
  const mover = useCallback((k: number) => onSel(IMAGENES[(idx + k + IMAGENES.length) % IMAGENES.length].id), [idx, onSel])
  useEffect(() => {
    const medir = () => setTam({ w: window.innerWidth, h: window.innerHeight })
    medir()
    window.addEventListener('resize', medir)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      if (e.key === 'ArrowRight') mover(1)
      if (e.key === 'ArrowLeft') mover(-1)
    }
    window.addEventListener('keydown', tecla)
    return () => { window.removeEventListener('resize', medir); window.removeEventListener('keydown', tecla) }
  }, [mover, onCerrar])
  if (!tam.w) return null
  const [W, H] = TAMANOS[sel]
  const ancho = Math.max(200, Math.floor(Math.min(tam.w - 180, ((tam.h - 110) * W) / H)))
  const boton = 'flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20'
  return createPortal(
    <div role="dialog" aria-modal aria-label="Imagen a pantalla completa" className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm" onClick={onCerrar}>
      <div className="absolute left-0 right-0 top-0 flex items-center justify-between px-5 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <span className="text-[14px] font-semibold">{nombreDeImagen(sel)} <span className="font-normal text-white/60">· {idx + 1} de {IMAGENES.length} · {W} × {H}{idioma !== 'es' ? ` · ${datosDeIdioma(idioma).nombre}` : ''}</span></span>
        <button type="button" aria-label="Cerrar" className={boton} onClick={onCerrar}><X size={20} /></button>
      </div>
      <div className="flex items-center gap-5" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Anterior" className={boton} onClick={() => mover(-1)}><ChevronLeft size={24} /></button>
        <Vista key={`v-${sel}`} id={sel} plan={plan} d={d} r={r} ancho={ancho} composicion={ajustes[sel]?.composicion} idioma={idioma} className="rounded-[4px] shadow-2xl" />
        <button type="button" aria-label="Siguiente" className={boton} onClick={() => mover(1)}><ChevronRight size={24} /></button>
      </div>
    </div>,
    document.body,
  )
}

export function EditorDeListing({ id, onVolver }: { id: string; onVolver: () => void }) {
  const [datos, setDatos] = useState<ProyectoCompleto | null>(null)
  const [enlaces, setEnlaces] = useState<Record<string, string>>({})
  const enlacesRef = useRef<Record<string, string>>({})
  const [plan, setPlanLocal] = useState<Plan | null>(null)
  const [diseno, setDisenoLocal] = useState<Diseno | null>(null)
  const [ajustes, setAjustesLocal] = useState<Proyecto['imagenes']>({})
  const [info, setInfoLocal] = useState<Info>({ nombre: '', marca: '', notas: '', asin: '', busquedas: '', sinPersonas: false })
  const [avisos, setAvisos] = useState<Partial<Record<IdImagen, string[]>>>({})
  const [kits, setKits] = useState<KitDeMarca[] | null>(null)
  const [sel, setSel] = useState<IdImagen>('principal')
  const [pestana, setPestana] = useState<Pestana>('imagen')
  const [error, setError] = useState<string | null>(null)
  const [guardado, setGuardado] = useState<'ok' | 'pendiente' | 'guardando' | 'error'>('ok')
  const [subiendo, setSubiendo] = useState<{ hecho: number; total: number } | null>(null)
  const [borrar, setBorrar] = useState(false)
  const [panelDescarga, setPanelDescarga] = useState(false)
  const [visor, setVisor] = useState(false)
  const [perfil, setPerfil] = useState<PerfilDePeso['id']>('equilibrado')
  const [ladoListing, setLadoListing] = useState<'2000' | '1600'>('2000')
  const [tamAplus, setTamAplus] = useState<'970' | '1940'>('970')
  const [exportando, setExportando] = useState<{ hecho: number; total: number } | null>(null)
  const [resultado, setResultado] = useState<Array<{ nombre: string; peso: number; calidad: number }>>([])
  const tocado = useRef({ plan: false, diseno: false, ajustes: false, info: false })
  /* Los idiomas: el que se ve, sus textos y las rutas retocadas aquí que aún no están guardadas (o van de camino) */
  const [idioma, setIdioma] = useState<IdiomaOEs>('es')
  const [traducciones, setTraduccionesLocal] = useState<Partial<Record<Idioma, TextosDeIdioma>>>({})
  const sinGuardarTrad = useRef<Partial<Record<Idioma, Set<string>>>>({})
  const enVueloTrad = useRef<Partial<Record<Idioma, Set<string>>>>({})
  const estadosTrad = useRef<Partial<Record<Idioma, string>>>({})
  const [idiomasDescarga, setIdiomasDescarga] = useState<IdiomaOEs[]>(['es'])
  const [rehacer, setRehacer] = useState(false)
  const finPlan = useRef<string | undefined>(undefined)
  const vistas = useRef<Partial<Record<IdImagen, VistaRef | null>>>({})
  const [refGrande, anchoGrande] = useAncho<HTMLDivElement>()

  /* ------------------------------------------------------------------------------------------------ cargar */
  const cargar = useCallback(async () => {
    try {
      const j = await api<ProyectoCompleto>(`/api/imagenes-listing/${id}`)
      // Los enlaces firmados cambian en cada lectura: se quedan los primeros (valen 12 h) para no recargar las imágenes
      let cambio = false
      const nuevos = { ...enlacesRef.current }
      for (const [k, v] of Object.entries(j.enlaces)) if (!nuevos[k]) { nuevos[k] = v; cambio = true }
      if (cambio) { enlacesRef.current = nuevos; setEnlaces(nuevos) }
      setDatos(j)
      const fin = j.proyecto.plan.fin
      if (j.plan && (fin !== finPlan.current || !tocado.current.plan)) {
        if (fin !== finPlan.current) tocado.current.plan = false
        finPlan.current = fin
        setPlanLocal(j.plan)
      }
      if (!tocado.current.diseno) setDisenoLocal(j.proyecto.diseno ? completarDiseno(j.proyecto.diseno, j.plan) : j.plan ? completarDiseno(null, j.plan) : null)
      if (!tocado.current.ajustes) setAjustesLocal(j.proyecto.imagenes ?? {})
      if (!tocado.current.info) setInfoLocal({ nombre: j.proyecto.nombre, marca: j.proyecto.marca, notas: j.proyecto.notas, asin: j.proyecto.asin ?? '', busquedas: j.proyecto.busquedas ?? '', sinPersonas: !!j.proyecto.sinPersonas })
      // Los textos de cada idioma: los del servidor, con lo retocado aquí encima mientras no esté guardado
      setTraduccionesLocal((local) => {
        const nuevo: Partial<Record<Idioma, TextosDeIdioma>> = {}
        for (const [i, t] of Object.entries(j.traducciones ?? {}) as Array<[Idioma, TextosDeIdioma]>) {
          const propios = [...(sinGuardarTrad.current[i] ?? []), ...(enVueloTrad.current[i] ?? [])]
          const l = local[i]
          if (!propios.length || !l) { nuevo[i] = t; continue }
          const m: TextosDeIdioma = { textos: { ...t.textos }, ia: t.ia, origen: { ...t.origen } }
          for (const r of propios) {
            if (l.textos[r] !== undefined) m.textos[r] = l.textos[r]
            if (l.origen[r] !== undefined) m.origen[r] = l.origen[r]
          }
          nuevo[i] = m
        }
        for (const [i, t] of Object.entries(local) as Array<[Idioma, TextosDeIdioma]>) if (!nuevo[i] && (sinGuardarTrad.current[i]?.size || enVueloTrad.current[i]?.size)) nuevo[i] = t
        return JSON.stringify(nuevo) === JSON.stringify(local) ? local : nuevo
      })
      // Aviso al terminar una traducción
      for (const [i, t] of Object.entries(j.proyecto.traducciones ?? {}) as Array<[Idioma, NonNullable<Proyecto['traducciones']>[Idioma]]>) {
        if (!t) continue
        const antes = estadosTrad.current[i]
        if (antes === 'generando' && t.estado === 'lista') toast.success(`Textos en ${datosDeIdioma(i).lengua}, listos${t.error ? ` (${t.error})` : ''}`)
        if (antes === 'generando' && t.estado === 'error') toast.error(`No se ha podido traducir al ${datosDeIdioma(i).lengua}: ${t.error ?? 'error'}`)
        estadosTrad.current[i] = t.estado
      }
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id])

  useEffect(() => { void cargar() }, [cargar])

  const traduciendo = !!datos && Object.values(datos.proyecto.traducciones ?? {}).some((t) => t?.estado === 'generando')
  const generando = !!datos && (datos.proyecto.plan.estado === 'generando' || Object.values(datos.escenas).some((e) => e?.estado === 'generando') || traduciendo)
  useEffect(() => {
    if (!generando) return
    const t = setInterval(() => void cargar(), 4000)
    return () => clearInterval(t)
  }, [generando, cargar])

  /* ------------------------------------------------------------------------------------------------ guardar solo */
  const guardarAhora = useRef<() => Promise<void>>(async () => undefined)
  const estado = useRef({ plan, diseno, ajustes, info, traducciones })
  estado.current = { plan, diseno, ajustes, info, traducciones }
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendiente = useRef(false)
  guardarAhora.current = async () => {
    if (temporizador.current) clearTimeout(temporizador.current)
    if (!pendiente.current) return
    pendiente.current = false
    const s = estado.current
    const cuerpo: Record<string, unknown> = {}
    if (tocado.current.plan && s.plan) cuerpo.plan = s.plan
    if (tocado.current.diseno && s.diseno) cuerpo.diseno = s.diseno
    if (tocado.current.ajustes) cuerpo.imagenes = s.ajustes
    if (tocado.current.info) Object.assign(cuerpo, s.info)
    // De cada idioma, solo las rutas retocadas (así no se pisa lo que haya traducido la IA mientras tanto)
    const enviados: Array<[Idioma, string[]]> = []
    const trad: Record<string, { textos: Record<string, string>; origen: Record<string, string> }> = {}
    for (const [i, rutas] of Object.entries(sinGuardarTrad.current) as Array<[Idioma, Set<string>]>) {
      const t = s.traducciones[i]
      if (!rutas?.size || !t) continue
      const lista = [...rutas]
      trad[i] = { textos: Object.fromEntries(lista.filter((r) => t.textos[r] !== undefined).map((r) => [r, t.textos[r]])), origen: Object.fromEntries(lista.filter((r) => t.origen[r] !== undefined).map((r) => [r, t.origen[r]])) }
      enviados.push([i, lista])
      enVueloTrad.current[i] = new Set([...(enVueloTrad.current[i] ?? []), ...lista])
      rutas.clear()
    }
    if (enviados.length) cuerpo.traducciones = trad
    const soltar = () => { for (const [i, lista] of enviados) for (const r of lista) enVueloTrad.current[i]?.delete(r) }
    setGuardado('guardando')
    try {
      await api(`/api/imagenes-listing/${id}`, { method: 'PATCH', body: JSON.stringify(cuerpo) })
      soltar()
      setGuardado(pendiente.current ? 'pendiente' : 'ok')
    } catch (e) {
      soltar()
      for (const [i, lista] of enviados) sinGuardarTrad.current[i] = new Set([...(sinGuardarTrad.current[i] ?? []), ...lista])
      pendiente.current = true
      setGuardado('error')
      toast.error(`No se ha guardado: ${(e as Error).message}`)
    }
  }
  const programar = () => {
    pendiente.current = true
    setGuardado('pendiente')
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => void guardarAhora.current(), 1000)
  }
  useEffect(() => () => { void guardarAhora.current() }, [])
  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => { if (pendiente.current) { void guardarAhora.current(); e.preventDefault() } }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [])

  const setPlan = (p: Plan) => { tocado.current.plan = true; setPlanLocal(p); programar() }
  const setDiseno = (d: Diseno) => { tocado.current.diseno = true; setDisenoLocal(d); programar() }
  const setAjustes = (a: Proyecto['imagenes']) => { tocado.current.ajustes = true; setAjustesLocal(a); programar() }
  const setInfo = (i: Info) => { tocado.current.info = true; setInfoLocal(i); programar() }
  const setTraduccion = (i: Idioma, t: TextosDeIdioma, cambiadas: string[]) => {
    if (!cambiadas.length) return
    const rutas = sinGuardarTrad.current[i] ?? new Set<string>()
    for (const r of cambiadas) rutas.add(r)
    sinGuardarTrad.current[i] = rutas
    setTraduccionesLocal((x) => ({ ...x, [i]: t }))
    programar()
  }

  /* ------------------------------------------------------------------------------------------------ lo que pintan las plantillas */
  const fotos = useMemo(() => datos?.proyecto.fotos ?? [], [datos])
  /** El plan con los textos de un idioma encima (lo que no está traducido sale en español) */
  const planDe = useCallback((i: IdiomaOEs): Plan | null => (!plan ? null : i === 'es' ? plan : aplicarTextos(plan, traducciones[i]?.textos ?? {})), [plan, traducciones])
  const planIdioma = useMemo(() => planDe(idioma), [planDe, idioma])
  const planVisible = useMemo(() => (planIdioma && fotos.length ? normalizarPlan(planIdioma, fotos) : null), [planIdioma, fotos])
  const pendientesDe = useMemo(() => {
    const salida: Partial<Record<Idioma, string[]>> = {}
    if (plan) for (const i of IDIOMAS) if (traducciones[i.id]) salida[i.id] = pendientes(plan, traducciones[i.id])
    return salida
  }, [plan, traducciones])
  const recursos = useRecursos(datos, enlaces, planVisible, diseno)
  const d = diseno ?? (plan ? completarDiseno(null, plan) : null)

  /* ------------------------------------------------------------------------------------------------ acciones */
  const subir = async (archivos: File[]) => {
    setSubiendo({ hecho: 0, total: archivos.length })
    let hechos = 0
    const cola = [...archivos]
    await Promise.all([0, 1].map(async () => {
      for (let f = cola.shift(); f; f = cola.shift()) {
        try {
          const p = await prepararFoto(f)
          const fd = new FormData()
          fd.append('original', p.original, 'original.jpg')
          fd.append('recorte', p.recorte, p.recorte.type === 'image/webp' ? 'recorte.webp' : 'recorte.png')
          fd.append('datos', JSON.stringify(p.datos))
          await api(`/api/imagenes-listing/${id}/fotos`, { method: 'POST', body: fd })
        } catch (e) {
          toast.error((e as Error).message)
        }
        hechos++
        setSubiendo({ hecho: hechos, total: archivos.length })
      }
    }))
    setSubiendo(null)
    await cargar()
  }

  const quitarFoto = async (fid: string) => {
    try {
      await api(`/api/imagenes-listing/${id}/fotos?foto=${fid}`, { method: 'DELETE' })
      await cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  const [recortando, setRecortando] = useState<string | null>(null)
  const recortarFoto = async (fid: string) => {
    setRecortando(fid)
    try {
      await api(`/api/imagenes-listing/${id}/fotos?foto=${fid}`, { method: 'PATCH' })
      await cargar()
      toast.success('Fondo quitado de nuevo')
    } catch (e) { toast.error((e as Error).message) } finally { setRecortando(null) }
  }

  const generar = async (que: 'todo' | 'textos' | 'escenas') => {
    try {
      await guardarAhora.current()
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'generar', que }) })
      toast.success(que === 'escenas' ? 'Haciendo las escenas: unos minutos' : 'La IA está trabajando: unos minutos. Puedes cerrar esta pantalla.')
      await cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  const rehacerEscena = async (clave: string, instruccion: string, sinPersonas?: boolean) => {
    try {
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'escena', clave, instruccion, sinPersonas }) })
      await cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  const elegir = async (clave: string, cambios: { ruta?: string; aprobado?: boolean }) => {
    setDatos((x) => {
      if (!x) return x
      const e = x.escenas[clave]
      if (!e) return x
      const i = cambios.ruta ? e.intentos.find((k) => k.ruta === cambios.ruta) : undefined
      return { ...x, escenas: { ...x.escenas, [clave]: { ...e, ...(i ? { elegida: i.ruta, ancho: i.ancho, alto: i.alto } : {}), ...(cambios.aprobado !== undefined ? { aprobado: cambios.aprobado } : {}) } } }
    })
    try {
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'elegir', clave, ruta: cambios.ruta ?? null, aprobado: cambios.aprobado }) })
    } catch (e) {
      toast.error((e as Error).message)
      await cargar()
    }
  }

  /* ------------------------------------------------------------------------------------------------ kit de marca y copiar estilo */
  const cargarKits = useCallback(async () => {
    try { setKits((await api<{ kits: KitDeMarca[] }>('/api/imagenes-listing/kits')).kits) } catch { setKits([]) }
  }, [])
  useEffect(() => { if (pestana === 'diseno' && kits === null) void cargarKits() }, [pestana, kits, cargarKits])

  const aplicarKit = async (kid: string | null) => {
    try {
      await guardarAhora.current()
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'kit', kitId: kid }) })
      // El diseño pasa a ser el del kit: se deja de mandar el de la pantalla y se lee el del servidor
      if (kid) tocado.current.diseno = false
      await cargar()
      toast.success(kid ? 'Kit aplicado: diseño, logo y marca del cliente' : 'Kit desvinculado (el diseño se queda)')
    } catch (e) { toast.error((e as Error).message) }
  }
  const guardarKit = async (o: { nombre?: string; kitId?: string }) => {
    try {
      await guardarAhora.current()
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'guardar-kit', ...o }) })
      await Promise.all([cargar(), cargarKits()])
      toast.success(o.kitId ? 'Kit actualizado: los productos nuevos de esta marca saldrán así' : 'Kit guardado: aplícalo a los demás productos de esta marca')
    } catch (e) { toast.error((e as Error).message) }
  }
  const quitarAmbiente = async (kid: string) => {
    try {
      await api(`/api/imagenes-listing/kits?kit=${kid}&ambiente=1`, { method: 'DELETE' })
      await cargar()
    } catch (e) { toast.error((e as Error).message) }
  }
  const fijarAmbiente = async (ruta: string) => {
    try {
      await api(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'ambiente', ruta }) })
      await cargar()
      toast.success('Ambiente de la marca guardado: las escenas nuevas de sus productos saldrán en este set')
    } catch (e) { toast.error((e as Error).message) }
  }
  const copiarEstilo = async (f: File) => {
    if (!d) return
    try {
      const fd = new FormData()
      fd.append('imagen', f, f.name)
      const j = await api<{ cambios: Partial<Diseno>; explicacion: string }>(`/api/imagenes-listing/${id}/estilo`, { method: 'POST', body: fd })
      const antes = d
      setDiseno({ ...d, ...j.cambios, colores: { ...d.colores, ...(j.cambios.colores ?? {}) } })
      toast.success(j.explicacion || 'Estilo copiado', { duration: 12_000, action: { label: 'Deshacer', onClick: () => setDiseno(antes) } })
      void cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  const reescribir = async (instruccion: string) => {
    try {
      await guardarAhora.current()
      const j = await api<{ plan: Plan }>(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'textos', imagen: sel, instruccion }) })
      setPlanLocal(j.plan)
      toast.success('Textos nuevos en esta imagen')
      void cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  /* ------------------------------------------------------------------------------------------------ idiomas */
  const traducir = async (idiomas: Idioma[], todo: boolean) => {
    try {
      await guardarAhora.current()
      const j = await api<{ lanzados: Idioma[] }>(`/api/imagenes-listing/${id}`, { method: 'POST', body: JSON.stringify({ accion: 'traducir', idiomas, todo }) })
      for (const i of j.lanzados) estadosTrad.current[i] = 'generando'
      toast.success(j.lanzados.length ? `Traduciendo al ${j.lanzados.map((i) => datosDeIdioma(i).lengua).join(', ')}: menos de un minuto` : 'Ya se estaba traduciendo')
      await cargar()
    } catch (e) { toast.error((e as Error).message) }
  }

  useEffect(() => { if (panelDescarga) setIdiomasDescarga([idioma]) }, [panelDescarga]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setRehacer(false) }, [idioma])

  /** Los cambios del panel de la imagen: en español, al plan; en otro idioma, los textos a ese idioma y lo demás (fotos, iconos) al español */
  const cambiarDesdePanel = (p: Plan) => {
    if (idioma === 'es' || !plan) return setPlan(p)
    const r = separarEdicion(plan, p, traducciones[idioma] ?? textosVacios())
    setTraduccion(idioma, r.t, r.cambiados)
    if (r.cambioEs) setPlan(r.planEs)
  }

  const subirLogo = async (f: File) => {
    try {
      const l = await prepararLogo(f)
      const fd = new FormData()
      fd.append('png', l.png, 'logo.png')
      fd.append('datos', JSON.stringify({ ancho: l.ancho, alto: l.alto, vector: l.vector }))
      await api(`/api/imagenes-listing/${id}/logo`, { method: 'POST', body: fd })
      await cargar()
      if (d) setDiseno({ ...d, marcaVisible: true, marcaModo: 'logo' })
      toast.success(l.vector ? 'Logo sin fondo y vectorizado' : 'Logo sin fondo (demasiado complejo para vectorizar: va con sus colores)')
    } catch (e) { toast.error((e as Error).message) }
  }

  const quitarLogo = async () => {
    try {
      await api(`/api/imagenes-listing/${id}/logo`, { method: 'DELETE' })
      await cargar()
      if (d) setDiseno({ ...d, marcaModo: 'texto' })
    } catch (e) { toast.error((e as Error).message) }
  }

  const borrarProyecto = async () => {
    await api(`/api/imagenes-listing/${id}`, { method: 'DELETE' })
    pendiente.current = false
    toast.success('Producto borrado')
    onVolver()
  }

  /* ------------------------------------------------------------------------------------------------ descargar (con el optimizador) */
  /** Pinta y optimiza las imágenes pedidas (la base de la descarga y de la presentación) */
  const generarJpegs = async (ids: IdImagen[], perf: PerfilDePeso, lado: number, aplusAncho: number, alAvanzar: (n: number) => void, fuente: Partial<Record<IdImagen, VistaRef | null>> = vistas.current, carpeta = '') => {
    if (!d) return []
    const par = parejaDe(d.pareja)
    await esperarFuentes([par.titulo.familia, par.texto.familia])
    const css = await cssDeFuentes(d.pareja).catch(() => '')
    const salida: Array<{ id: IdImagen; nombre: string; blob: Blob; calidad: number; ancho: number; alto: number }> = []
    for (const [n, idImg] of ids.entries()) {
      const v = fuente[idImg]
      v?.ajustar()
      const nodo = v?.nodo()
      if (!nodo) continue
      const [W, H] = TAMANOS[idImg]
      const [sw, sh] = IMAGENES.find((x) => x.id === idImg)?.grupo === 'aplus' ? [aplusAncho, Math.round((aplusAncho * 1200) / 1940)] : [lado, lado]
      const lienzo = await pintar(nodo, W, H, sw, sh, css)
      const { blob, calidad } = await jpegOptimo(lienzo, perf)
      salida.push({ id: idImg, nombre: `${carpeta}${archivoDeImagen(idImg)}`, blob, calidad, ancho: sw, alto: sh })
      alAvanzar(n + 1)
    }
    return salida
  }

  /**
   * Las imágenes de otro idioma se pintan fuera de la pantalla (las miniaturas son las del idioma que se ve): se montan, se espera a que
   * carguen sus fotos y se devuelven sus vistas, con los textos ya ajustados.
   */
  const [oculto, setOculto] = useState<{ n: number; idioma: IdiomaOEs } | null>(null)
  const vistasOcultas = useRef<Partial<Record<IdImagen, VistaRef | null>>>({})
  const planOculto = useMemo(() => {
    const p = oculto ? planDe(oculto.idioma) : null
    return p && fotos.length ? normalizarPlan(p, fotos) : null
  }, [oculto, planDe, fotos])
  const prepararOculto = async (i: IdiomaOEs) => {
    vistasOcultas.current = {}
    setOculto((o) => ({ n: (o?.n ?? 0) + 1, idioma: i }))
    const inicio = Date.now()
    while (!IMAGENES.every((x) => vistasOcultas.current[x.id]?.nodo())) {
      if (Date.now() - inicio > 15_000) throw new Error(`no se han podido preparar las imágenes en ${i === 'es' ? 'español' : datosDeIdioma(i).lengua}`)
      await new Promise((r) => setTimeout(r, 60))
    }
    const imgs = IMAGENES.flatMap((x) => [...(vistasOcultas.current[x.id]?.nodo()?.querySelectorAll('img') ?? [])])
    await Promise.all(imgs.map((im) => (im.complete ? null : new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }) }))))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    return { ...vistasOcultas.current }
  }

  const nombreIdioma = (i: IdiomaOEs) => (i === 'es' ? 'Español' : datosDeIdioma(i).nombre)
  const codigoIdioma = (i: IdiomaOEs) => (i === 'es' ? 'ES' : datosDeIdioma(i).codigo)

  /** Descarga en uno o varios idiomas (varios: una carpeta por idioma dentro del ZIP) */
  const descargar = async (ids: IdImagen[], langs: IdiomaOEs[] = [idioma]) => {
    if (!d || !ids.length || !langs.length) return
    const perf = PERFILES.find((p) => p.id === perfil) ?? PERFILES[1]
    const total = ids.length * langs.length
    setExportando({ hecho: 0, total })
    setResultado([])
    const conAvisos: string[] = []
    try {
      const archivos: Awaited<ReturnType<typeof generarJpegs>> = []
      for (const [k, lang] of langs.entries()) {
        const fuente = lang === idioma ? vistas.current : await prepararOculto(lang)
        if (lang !== idioma) {
          const deTexto = ids.filter((x) => (fuente[x]?.avisos() ?? []).some((a) => /^(No cabe|Texto muy encogido|Hay demasiado texto)/.test(a)))
          if (deTexto.length) conAvisos.push(`${nombreIdioma(lang)}: ${deTexto.map(nombreDeImagen).join(', ')}`)
        }
        const carpeta = langs.length > 1 ? `${codigoIdioma(lang)}/` : ''
        archivos.push(...await generarJpegs(ids, perf, Number(ladoListing), tamAplus === '970' ? 970 : 1940, (n) => setExportando({ hecho: k * ids.length + n, total }), fuente, carpeta))
      }
      setOculto(null)
      const filas = archivos.map((a) => ({ nombre: a.nombre, peso: a.blob.size, calidad: a.calidad }))
      const sufijo = langs.length === 1 && langs[0] !== 'es' ? `-${codigoIdioma(langs[0]).toLowerCase()}` : ''
      if (archivos.length === 1) descargarBlob(archivos[0].blob, `${nombreDeArchivo(info.nombre)}${sufijo}-${archivos[0].nombre}`)
      else if (archivos.length > 1) descargarBlob(await zip(archivos), `${nombreDeArchivo(info.nombre)}${sufijo}-listing${langs.length > 1 ? '-idiomas' : ''}.zip`)
      setResultado(filas)
      const peso = filas.reduce((t, f) => t + f.peso, 0)
      toast.success(`${filas.length === 1 ? 'Imagen descargada' : `${filas.length} imágenes en ZIP${langs.length > 1 ? ` (${langs.length} idiomas)` : ''}`} · ${formatoPeso(peso)}`)
      if (conAvisos.length) toast.warning(`Textos encogidos o que no caben en ${conAvisos.join(' · ')}. Míralos en el editor con ese idioma.`, { duration: 15_000 })
    } catch (e) {
      setOculto(null)
      toast.error(`No se ha podido descargar: ${(e as Error).message}`)
    } finally {
      setExportando(null)
    }
  }
  const visibles = IMAGENES.filter((i) => !ajustes[i.id]?.oculta).map((i) => i.id)

  /** La presentación en PDF para el cliente: las imágenes a 1600 px (y las A+ al doble de Amazon), equilibradas, para que el PDF pese poco */
  const [presentando, setPresentando] = useState<{ hecho: number; total: number } | null>(null)
  const presentacion = async () => {
    if (!d || !planIdioma || !visibles.length) return
    const total = visibles.length * 2 + 2
    setPresentando({ hecho: 0, total })
    try {
      const imgs = await generarJpegs(visibles, PERFILES[1], 1600, 1940, (n) => setPresentando({ hecho: n, total }))
      const { crearPresentacion } = await import('./presentacion')
      const blob = await crearPresentacion({
        producto: info.nombre, marca: planIdioma.producto.marca || info.marca, version: idioma === 'es' ? undefined : `Versión en ${datosDeIdioma(idioma).lengua}`,
        paginas: imgs.map((x, i) => {
          const img = IMAGENES.find((y) => y.id === x.id)!
          const k = CLAVE_DE_TEXTOS[x.id]
          const mensaje = k ? (planIdioma[k] as { titular?: string }).titular : undefined
          return { id: x.id, numero: i + 1, nombre: img.nombre.replace(/^A\+ \d · /, ''), grupo: img.grupo, mensaje, jpeg: x.blob, ancho: x.ancho, alto: x.alto }
        }),
        alAvanzar: (h) => setPresentando({ hecho: visibles.length + h, total }),
      })
      descargarBlob(blob, `${nombreDeArchivo(info.nombre)}${idioma === 'es' ? '' : `-${codigoIdioma(idioma).toLowerCase()}`}-presentacion.pdf`)
      toast.success(`Presentación en PDF · ${formatoPeso(blob.size)}`)
    } catch (e) {
      toast.error(`No se ha podido hacer la presentación: ${(e as Error).message}`)
    } finally {
      setPresentando(null)
    }
  }

  /* ------------------------------------------------------------------------------------------------ pintar */
  const fuentes = useMemo(() => enlaceDeFuentes(PAREJAS.map((p) => p.id)), [])
  const idx = IMAGENES.findIndex((i) => i.id === sel)
  const mover = (k: number) => setSel(IMAGENES[(idx + k + IMAGENES.length) % IMAGENES.length].id)

  if (error && !datos) {
    return <EstadoVacio titulo="No se ha podido abrir el producto" descripcion={error} accion={{ texto: 'Volver', onClick: onVolver }} />
  }
  if (!datos) {
    return (
      <div className="mx-auto w-full max-w-[1500px] space-y-4">
        <Esqueleto className="h-16 w-full rounded-[14px]" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]"><Esqueleto className="aspect-square w-full rounded-[14px]" /><Esqueleto className="h-[600px] w-full rounded-[14px]" /></div>
      </div>
    )
  }

  const listo = planVisible && d && recursos ? { p: planVisible, d, r: recursos } : null
  const escenaSel = ESCENA_DE_IMAGEN[sel]
  const generandoSel = escenaSel && datos.escenas[escenaSel.clave]?.estado === 'generando'
  const textoGuardado = { ok: 'Guardado', pendiente: 'Sin guardar…', guardando: 'Guardando…', error: 'No se ha guardado' }[guardado]

  /* La barra de idiomas: cuál se ve y qué falta por traducir */
  const estadoTrad = datos.proyecto.traducciones ?? {}
  const sinTraducir = IDIOMAS.filter((i) => !traducciones[i.id] && estadoTrad[i.id]?.estado !== 'generando').map((i) => i.id)
  const conCambios = IDIOMAS.filter((i) => traducciones[i.id] && (pendientesDe[i.id]?.length ?? 0) > 0 && estadoTrad[i.id]?.estado !== 'generando').map((i) => i.id)
  const totalCambios = conCambios.reduce((t, i) => t + (pendientesDe[i]?.length ?? 0), 0)
  const estadoSel = idioma === 'es' ? undefined : estadoTrad[idioma]
  const barraDeIdiomas = plan && (
    <div className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 py-2 shadow-[var(--ls-sombra-1)]">
      <div className="flex flex-wrap items-center gap-2">
        <Languages size={15} className="text-[var(--ls-t3)]" aria-hidden />
        <div role="radiogroup" aria-label="Idioma de los textos" className="flex flex-wrap gap-1">
          {(['es', ...IDIOMAS.map((i) => i.id)] as IdiomaOEs[]).map((i) => {
            const est = i === 'es' ? undefined : estadoTrad[i]
            const hay = i === 'es' || !!traducciones[i]
            const pend = i === 'es' ? 0 : (pendientesDe[i]?.length ?? 0)
            const activo = idioma === i
            const titulo = i === 'es' ? 'Español (el original)' : est?.estado === 'generando' ? 'Traduciendo…' : est?.estado === 'error' ? `Error: ${est.error ?? ''}` : !hay ? 'Sin traducir: sale en español' : pend ? `${pend} textos han cambiado en español` : datosDeIdioma(i).nombre
            return (
              <button key={i} type="button" role="radio" aria-checked={activo} onClick={() => setIdioma(i)} title={titulo}
                className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${activo ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)] text-[var(--ls-t1)]' : hay ? 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)]' : 'border-dashed border-[var(--ls-linea2)] text-[var(--ls-t4)] hover:text-[var(--ls-t2)]'}`}>
                {i === 'es' ? 'ES' : datosDeIdioma(i).codigo}
                {est?.estado === 'generando' && <Loader2 size={11} className="animate-spin" />}
                {est?.estado === 'error' && <span className="h-1.5 w-1.5 rounded-full bg-[var(--ls-e-rojo)]" />}
                {est?.estado !== 'generando' && hay && pend > 0 && <span className="rounded-full bg-[var(--ls-e-ambar)] px-1 text-[9.5px] font-bold leading-[14px] text-black">{pend}</span>}
              </button>
            )
          })}
        </div>
        <span className="ml-auto" />
        {traduciendo && <Insignia tono="ambar" vivo variante="suave">Traduciendo…</Insignia>}
        {conCambios.length > 0 && (
          <Boton tamano="sm" variante="secundario" icono={RefreshCw} onClick={() => void traducir(conCambios, false)}>Traducir lo que ha cambiado ({totalCambios})</Boton>
        )}
        {sinTraducir.length > 0 && (
          <Boton tamano="sm" variante={conCambios.length ? 'secundario' : 'primario'} icono={Languages} onClick={() => void traducir(sinTraducir, true)}>
            {sinTraducir.length === IDIOMAS.length ? 'Traducir a los 4 idiomas' : `Traducir al ${sinTraducir.map((i) => datosDeIdioma(i).lengua).join(', ')}`} · ≈ {dolares(0.04 * sinTraducir.length)}
          </Boton>
        )}
        {idioma !== 'es' && traducciones[idioma] && estadoSel?.estado !== 'generando' && (rehacer ? (
          <span className="flex items-center gap-1.5">
            <span className="text-[11.5px] text-[var(--ls-t3)]">Se pierden los retoques a mano.</span>
            <Boton tamano="sm" variante="peligro" onClick={() => { setRehacer(false); void traducir([idioma], true) }}>Rehacer</Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setRehacer(false)}>No</Boton>
          </span>
        ) : (
          <Boton tamano="sm" variante="fantasma" onClick={() => setRehacer(true)}>Rehacer la traducción</Boton>
        ))}
      </div>
      {idioma !== 'es' && !traducciones[idioma] && estadoSel?.estado !== 'generando' && (
        <p className="mt-1.5 text-[11.5px] text-[var(--ls-t3)]">Aún no está traducido al {datosDeIdioma(idioma).lengua}: lo que ves está en español.</p>
      )}
      {estadoSel?.error && <p className="mt-1.5 text-[11.5px] text-[var(--ls-e-rojo)]">{estadoSel.error}</p>}
    </div>
  )

  const panelProducto = (
    <PanelProducto datos={datos} enlaces={enlaces} plan={plan} info={info} onInfo={setInfo} onSubir={(a) => void subir(a)} subiendo={subiendo}
      onQuitarFoto={(f) => void quitarFoto(f)} onRecortarFoto={(f) => void recortarFoto(f)} recortando={recortando} onGenerar={generar} generando={generando} onBorrar={() => setBorrar(true)} />
  )

  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <link rel="stylesheet" href={fuentes} />
      <CabeceraDeModulo icono={ImagePlus} acento="marca" titulo={info.nombre || 'Producto'}
        subtitulo={<span className="flex flex-wrap items-center gap-2">{info.marca && <span>{info.marca}</span>}<span className="text-[var(--ls-t4)]">· {dolares(datos.coste)} de IA · {textoGuardado}</span></span>}
        junto={generando ? <Insignia tono="ambar" vivo variante="suave">La IA está trabajando</Insignia> : undefined}
        acciones={
          <div className="flex items-center gap-2">
            <Boton variante="fantasma" icono={ArrowLeft} onClick={() => { void guardarAhora.current(); onVolver() }}>Productos</Boton>
            {listo && <Boton variante="primario" icono={Download} onClick={() => setPanelDescarga(true)}>Descargar</Boton>}
          </div>
        } />

      {!listo ? (
        <div className="mx-auto mt-4 max-w-[760px] overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
          {datos.proyecto.plan.estado === 'listo' && !recursos && fotos.length > 0
            ? <div className="flex items-center gap-2 p-6 text-[13px] text-[var(--ls-t3)]"><Loader2 size={16} className="animate-spin" /> Preparando las imágenes…</div>
            : panelProducto}
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_430px]">
          {/* LAS IMÁGENES */}
          <div className="min-w-0 space-y-3 lg:sticky lg:top-4">
            {barraDeIdiomas}
            <div className="overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
              <div className="flex items-center gap-2 border-b border-[var(--ls-linea)] px-3 py-2">
                <Boton tamano="sm" variante="fantasma" soloIcono icono={ChevronLeft} aria-label="Anterior" onClick={() => mover(-1)} />
                <span className="text-[13.5px] font-semibold text-[var(--ls-t1)]">{nombreDeImagen(sel)}</span>
                <span className="text-[12px] text-[var(--ls-t4)]">{idx + 1} de {IMAGENES.length} · {TAMANOS[sel].join(' × ')}</span>
                {ajustes[sel]?.oculta && <Insignia tono="gris" variante="suave" icono={EyeOff}>Fuera de la descarga</Insignia>}
                {generandoSel && <Insignia tono="ambar" vivo variante="suave">Rehaciendo la escena</Insignia>}
                <span className="ml-auto" />
                <Boton tamano="sm" variante="fantasma" icono={Maximize2} onClick={() => setVisor(true)}>Pantalla completa</Boton>
                <Boton tamano="sm" variante="fantasma" soloIcono icono={ChevronRight} aria-label="Siguiente" onClick={() => mover(1)} />
              </div>
              <div ref={refGrande} className="flex justify-center bg-[repeating-conic-gradient(var(--ls-sup2)_0%_25%,var(--ls-sup)_0%_50%)] bg-[length:22px_22px] p-3">
                {anchoGrande > 0 && (
                  <button type="button" title="Ver a pantalla completa" onClick={() => setVisor(true)} className="cursor-zoom-in">
                    <Vista key={`g-${sel}`} id={sel} plan={listo.p} d={listo.d} r={listo.r} composicion={ajustes[sel]?.composicion} idioma={idioma}
                      ancho={Math.min(anchoGrande, TAMANOS[sel][0] === 2000 ? 760 : 900)} className="rounded-[6px] shadow-[var(--ls-sombra-2)]" />
                  </button>
                )}
              </div>
            </div>
            <div className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3 shadow-[var(--ls-sombra-1)]">
              {(['listing', 'aplus'] as const).map((g) => (
                <div key={g} className="mb-2 last:mb-0">
                  <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t4)]">{g === 'listing' ? 'Listing · 7 fotos' : 'A+ · 4 módulos'}</p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {IMAGENES.filter((i) => i.grupo === g).map((i) => {
                      const esc = ESCENA_DE_IMAGEN[i.id]
                      const gen = esc && datos.escenas[esc.clave]?.estado === 'generando'
                      return (
                        <button key={i.id} type="button" onClick={() => { setSel(i.id); setPestana('imagen') }} title={i.nombre}
                          className={`relative flex-none overflow-hidden rounded-[8px] border-2 transition ${sel === i.id ? 'border-[var(--ls-acc-graf)]' : 'border-transparent hover:border-[var(--ls-linea2)]'} ${ajustes[i.id]?.oculta ? 'opacity-40' : ''}`}>
                          <Vista ref={(v) => { vistas.current[i.id] = v }} id={i.id} plan={listo.p} d={listo.d} r={listo.r} ancho={g === 'listing' ? 112 : 172} diferir composicion={ajustes[i.id]?.composicion} idioma={idioma}
                            onAvisos={(a) => setAvisos((x) => (JSON.stringify(x[i.id] ?? []) === JSON.stringify(a) ? x : { ...x, [i.id]: a }))} />
                          {(avisos[i.id]?.length ?? 0) > 0 && <span title={avisos[i.id]!.join('\n')} className="absolute left-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--ls-e-ambar)] px-1 text-[10px] font-bold text-black">{avisos[i.id]!.length}</span>}
                          <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 text-[9.5px] font-medium text-white">{i.nombre}</span>
                          {gen && <span className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5"><Loader2 size={11} className="animate-spin text-white" /></span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* LOS PANELES */}
          <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
            <div className="border-b border-[var(--ls-linea)] px-3 pt-2">
              <Pestanas etiqueta="Paneles" acento="marca" valor={pestana} onCambio={setPestana}
                opciones={[{ id: 'imagen', texto: 'Esta imagen', icono: PenLine }, { id: 'diseno', texto: 'Diseño', icono: Palette }, { id: 'producto', texto: 'Producto', icono: Package }]} />
            </div>
            <div className="max-h-[calc(100vh-170px)] overflow-y-auto">
              {pestana === 'imagen' && plan && planIdioma && (
                <PanelImagen imagen={sel} nombre={nombreDeImagen(sel)} plan={planIdioma} fotos={fotos} enlaces={enlaces} escenas={datos.escenas} ajustes={ajustes[sel] ?? {}}
                  planIa={idioma === 'es' ? datos.planIa : traducciones[idioma] ? aplicarTextos(planIdioma, traducciones[idioma]!.ia) : null}
                  idioma={idioma === 'es' ? null : datosDeIdioma(idioma)}
                  pendientesAqui={idioma === 'es' || !traducciones[idioma] ? 0 : (pendientesDe[idioma] ?? []).filter((r) => r.startsWith(`${CLAVE_DE_TEXTOS[sel] ?? '-'}.`) || (sel === 'aplus4' && r.startsWith('marca.sello.'))).length}
                  onPlan={cambiarDesdePanel} onAjustes={(a: AjustesDeImagen) => setAjustes({ ...ajustes, [sel]: a })} onReescribir={reescribir} onEscena={rehacerEscena}
                  onElegir={(c, ruta) => void elegir(c, { ruta })} onAprobar={(c, v) => void elegir(c, { aprobado: v })} onDescargar={() => void descargar([sel])}
                  avisos={avisos[sel] ?? []} composiciones={COMPOSICIONES[sel]} composicion={ajustes[sel]?.composicion ?? (listo ? composicionPorDefecto(sel, listo.d) : undefined)}
                  muestra={(c) => (listo ? <Vista key={`m-${sel}-${c}`} id={sel} plan={listo.p} d={listo.d} r={listo.r} ancho={124} diferir composicion={c} idioma={idioma} /> : null)}
                  sinPersonas={info.sinPersonas} onAmbiente={datos.kit ? fijarAmbiente : undefined} />
              )}
              {pestana === 'diseno' && plan && d && (
                <PanelDiseno d={d} plan={plan} onCambio={setDiseno} onMarca={(m) => setPlan({ ...plan, producto: { ...plan.producto, marca: m } })}
                  logo={datos.proyecto.logo && enlaces[datos.proyecto.logo.ruta] ? { url: enlaces[datos.proyecto.logo.ruta], vector: datos.proyecto.logo.vector } : null}
                  onSubirLogo={subirLogo} onQuitarLogo={quitarLogo}
                  kits={kits} kit={datos.kit ?? null} enlaces={enlaces} onAplicarKit={aplicarKit} onGuardarKit={guardarKit} onQuitarAmbiente={quitarAmbiente} onCopiarEstilo={copiarEstilo} />
              )}
              {pestana === 'producto' && panelProducto}
            </div>
          </div>
        </div>
      )}

      <PanelLateral abierto={panelDescarga} onCambio={setPanelDescarga} titulo="Descargar las imágenes" descripcion="Optimizadas: JPEG con la calidad justa para que pesen poco sin perder nada a la vista." icono={Download} acento="marca"
        pie={
          <div className="flex w-full flex-col gap-2">
            <Boton variante="primario" icono={Download} cargando={!!exportando} disabled={!visibles.length || !idiomasDescarga.length || !!presentando} onClick={() => void descargar(visibles, idiomasDescarga)} className="w-full justify-center">
              {exportando ? `Preparando ${exportando.hecho} de ${exportando.total}…` : `Descargar ${visibles.length * Math.max(1, idiomasDescarga.length)} en ZIP${idiomasDescarga.length > 1 ? ` · ${idiomasDescarga.length} idiomas` : idiomasDescarga[0] && idiomasDescarga[0] !== 'es' ? ` · ${nombreIdioma(idiomasDescarga[0])}` : ''}`}
            </Boton>
            <Boton variante="secundario" icono={Presentation} cargando={!!presentando} disabled={!visibles.length || !!exportando} onClick={() => void presentacion()} className="w-full justify-center">
              {presentando ? `Montando la presentación ${presentando.hecho} de ${presentando.total}…` : `Presentación en PDF para el cliente${idioma === 'es' ? '' : ` (${datosDeIdioma(idioma).lengua})`}`}
            </Boton>
          </div>
        }>
        <div className="-mx-4">
          <Seccion titulo="Idiomas" ayuda="Con varios, cada idioma va en su carpeta del ZIP. La presentación en PDF sale en el idioma que estás viendo.">
            <div className="flex flex-wrap gap-1.5">
              {(['es', ...IDIOMAS.map((i) => i.id)] as IdiomaOEs[]).map((i) => {
                const hay = i === 'es' || !!traducciones[i]
                const activo = idiomasDescarga.includes(i)
                return (
                  <button key={i} type="button" role="checkbox" aria-checked={activo} disabled={!hay} title={hay ? undefined : 'Sin traducir'}
                    onClick={() => setIdiomasDescarga((x) => (activo ? x.filter((y) => y !== i) : [...x, i].sort((a, b) => ['es', 'fr', 'it', 'de', 'en'].indexOf(a) - ['es', 'fr', 'it', 'de', 'en'].indexOf(b))))}
                    className={`rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${activo ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)]'}`}>
                    {activo ? '✓ ' : ''}{nombreIdioma(i)}
                  </button>
                )
              })}
            </div>
            {idiomasDescarga.some((i) => i !== 'es' && (pendientesDe[i]?.length ?? 0) > 0) && (
              <p className="mt-2 text-[11.5px] text-[var(--ls-e-ambar)]">
                {idiomasDescarga.filter((i) => i !== 'es' && (pendientesDe[i]?.length ?? 0) > 0).map((i) => `${nombreIdioma(i)}: ${pendientesDe[i as Idioma]!.length} textos sin traducir (salen en español)`).join(' · ')}. Pulsa «Traducir lo que ha cambiado» encima de la imagen.
              </p>
            )}
          </Seccion>
          <Seccion titulo="Peso"><Chips etiqueta="Peso" opciones={PERFILES.map((p) => ({ id: p.id, nombre: p.nombre, detalle: p.detalle }))} valor={perfil} onCambio={setPerfil} />
            <p className="mt-2 text-[11.5px] text-[var(--ls-t4)]">{PERFILES.find((p) => p.id === perfil)?.detalle}. Amazon admite hasta 10 MB; las A+, 2 MB.</p>
          </Seccion>
          <Seccion titulo="Tamaño del listing"><Chips etiqueta="Tamaño del listing" opciones={[{ id: '2000', nombre: '2000 × 2000 (zoom)' }, { id: '1600', nombre: '1600 × 1600' }]} valor={ladoListing} onCambio={setLadoListing} /></Seccion>
          <Seccion titulo="Tamaño de las A+"><Chips etiqueta="Tamaño A+" opciones={[{ id: '970', nombre: '970 × 600 (el de Amazon)' }, { id: '1940', nombre: '1940 × 1200 (doble)' }]} valor={tamAplus} onCambio={setTamAplus} /></Seccion>
          {visibles.some((v) => (avisos[v]?.length ?? 0) > 0) && (
            <Seccion titulo="Antes de descargar" ayuda="Avisos de calidad: no impiden la descarga.">
              <ul className="space-y-1.5">
                {visibles.filter((v) => (avisos[v]?.length ?? 0) > 0).map((v) => (
                  <li key={v} className="text-[12px] leading-snug text-[var(--ls-t2)]">
                    <button type="button" className="font-semibold text-[var(--ls-e-ambar)] hover:underline" onClick={() => { setSel(v); setPestana('imagen'); setPanelDescarga(false) }}>{nombreDeImagen(v)}</button>: {avisos[v]!.join(' ')}
                  </li>
                ))}
              </ul>
            </Seccion>
          )}
          {resultado.some((r) => r.nombre.includes('/')) && (
            <Seccion titulo="Descargado">
              <ul className="space-y-1">
                {[...new Set(resultado.map((r) => r.nombre.split('/')[0]))].map((c) => {
                  const del = resultado.filter((r) => r.nombre.startsWith(`${c}/`))
                  return <li key={c} className="flex justify-between text-[12.5px] text-[var(--ls-t2)]"><span>{c} · {del.length} imágenes</span><span className="tabular-nums text-[var(--ls-t3)]">{formatoPeso(del.reduce((t, r) => t + r.peso, 0))}</span></li>
                })}
              </ul>
            </Seccion>
          )}
          <Seccion titulo={`Van ${visibles.length} de ${IMAGENES.length}`} ayuda="Quita una desde su panel («En la descarga»).">
            <ul className="space-y-1">
              {IMAGENES.map((i) => {
                const r = resultado.find((x) => x.nombre === archivoDeImagen(i.id))
                return (
                  <li key={i.id} className={`flex items-center justify-between text-[12.5px] ${ajustes[i.id]?.oculta ? 'text-[var(--ls-t4)] line-through' : 'text-[var(--ls-t2)]'}`}>
                    <span>{archivoDeImagen(i.id)}</span>
                    {r && <span className="tabular-nums text-[var(--ls-t3)]">{formatoPeso(r.peso)} · calidad {Math.round(r.calidad * 100)}</span>}
                  </li>
                )
              })}
            </ul>
            {resultado.length > 0 && <p className="mt-2 text-[12px] font-medium text-[var(--ls-t1)]">Total: {formatoPeso(resultado.reduce((t, r) => t + r.peso, 0))}</p>}
          </Seccion>
        </div>
      </PanelLateral>

      {visor && listo && <Visor sel={sel} onSel={setSel} onCerrar={() => setVisor(false)} plan={listo.p} d={listo.d} r={listo.r} ajustes={ajustes} idioma={idioma} />}

      {/* Las imágenes de otro idioma, fuera de la pantalla, mientras se descargan */}
      {oculto && listo && planOculto && (
        <div aria-hidden style={{ position: 'fixed', left: -30000, top: 0, pointerEvents: 'none' }}>
          {IMAGENES.map((i) => (
            <Vista key={`o${oculto.n}-${i.id}`} ref={(v) => { vistasOcultas.current[i.id] = v }} id={i.id} plan={planOculto} d={listo.d} r={listo.r} ancho={200} composicion={ajustes[i.id]?.composicion} idioma={oculto.idioma} />
          ))}
        </div>
      )}

      <Confirmacion abierto={borrar} onCambio={setBorrar} titulo="¿Borrar este producto?" descripcion="Se borran sus fotos, sus textos y todas las escenas de la IA. No se puede deshacer." palabra="BORRAR" textoConfirmar="Borrar" onConfirmar={borrarProyecto} />
    </div>
  )
}

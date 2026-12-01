'use client'
/**
 * IMÁGENES DE LISTING · EL EDITOR DE UN PRODUCTO.
 * ===============================================
 * A la izquierda, las 11 imágenes en vivo (la elegida en grande y todas en miniatura); a la derecha, tres pestañas:
 *   Imagen   — los textos de la elegida (gratis), pedirle otros a la IA (≈ 1 céntimo) y su escena (elegir intento, rehacerla con una indicación)
 *   Diseño   — tipografías, colores y estilos de cada pieza, para las 11 a la vez (gratis)
 *   Producto — el banco de fotos, lo que se sabe del producto y los botones para crear o rehacer con IA
 * Todo se guarda solo (un segundo después del último cambio). Descargar pasa por el optimizador (exportar.ts): JPEG con la calidad justa, sueltas o en ZIP.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Download, EyeOff, ImagePlus, Loader2, Maximize2, Palette, Package, PenLine, Presentation, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Boton, CabeceraDeModulo, Confirmacion, EstadoVacio, Esqueleto, Insignia, PanelLateral, Pestanas } from '@/components/ui-ls'
import { completarDiseno, enlaceDeFuentes, PAREJAS, parejaDe } from '@/lib/imagenes-listing/estilos'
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
function Visor({ sel, onSel, onCerrar, plan, d, r, ajustes }: { sel: IdImagen; onSel: (id: IdImagen) => void; onCerrar: () => void; plan: Plan; d: Diseno; r: Recursos; ajustes: Proyecto['imagenes'] }) {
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
        <span className="text-[14px] font-semibold">{nombreDeImagen(sel)} <span className="font-normal text-white/60">· {idx + 1} de {IMAGENES.length} · {W} × {H}</span></span>
        <button type="button" aria-label="Cerrar" className={boton} onClick={onCerrar}><X size={20} /></button>
      </div>
      <div className="flex items-center gap-5" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Anterior" className={boton} onClick={() => mover(-1)}><ChevronLeft size={24} /></button>
        <Vista key={`v-${sel}`} id={sel} plan={plan} d={d} r={r} ancho={ancho} composicion={ajustes[sel]?.composicion} className="rounded-[4px] shadow-2xl" />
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
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id])

  useEffect(() => { void cargar() }, [cargar])

  const generando = !!datos && (datos.proyecto.plan.estado === 'generando' || Object.values(datos.escenas).some((e) => e?.estado === 'generando'))
  useEffect(() => {
    if (!generando) return
    const t = setInterval(() => void cargar(), 4000)
    return () => clearInterval(t)
  }, [generando, cargar])

  /* ------------------------------------------------------------------------------------------------ guardar solo */
  const guardarAhora = useRef<() => Promise<void>>(async () => undefined)
  const estado = useRef({ plan, diseno, ajustes, info })
  estado.current = { plan, diseno, ajustes, info }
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
    setGuardado('guardando')
    try {
      await api(`/api/imagenes-listing/${id}`, { method: 'PATCH', body: JSON.stringify(cuerpo) })
      setGuardado(pendiente.current ? 'pendiente' : 'ok')
    } catch (e) {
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

  /* ------------------------------------------------------------------------------------------------ lo que pintan las plantillas */
  const fotos = useMemo(() => datos?.proyecto.fotos ?? [], [datos])
  const planVisible = useMemo(() => (plan && fotos.length ? normalizarPlan(plan, fotos) : null), [plan, fotos])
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
  const generarJpegs = async (ids: IdImagen[], perf: PerfilDePeso, lado: number, aplusAncho: number, alAvanzar: (n: number) => void) => {
    if (!d) return []
    const par = parejaDe(d.pareja)
    await esperarFuentes([par.titulo.familia, par.texto.familia])
    const css = await cssDeFuentes(d.pareja).catch(() => '')
    const salida: Array<{ id: IdImagen; nombre: string; blob: Blob; calidad: number; ancho: number; alto: number }> = []
    for (const [n, idImg] of ids.entries()) {
      const v = vistas.current[idImg]
      v?.ajustar()
      const nodo = v?.nodo()
      if (!nodo) continue
      const [W, H] = TAMANOS[idImg]
      const [sw, sh] = IMAGENES.find((x) => x.id === idImg)?.grupo === 'aplus' ? [aplusAncho, Math.round((aplusAncho * 1200) / 1940)] : [lado, lado]
      const lienzo = await pintar(nodo, W, H, sw, sh, css)
      const { blob, calidad } = await jpegOptimo(lienzo, perf)
      salida.push({ id: idImg, nombre: archivoDeImagen(idImg), blob, calidad, ancho: sw, alto: sh })
      alAvanzar(n + 1)
    }
    return salida
  }

  const descargar = async (ids: IdImagen[]) => {
    if (!d || !ids.length) return
    const perf = PERFILES.find((p) => p.id === perfil) ?? PERFILES[1]
    setExportando({ hecho: 0, total: ids.length })
    setResultado([])
    try {
      const archivos = await generarJpegs(ids, perf, Number(ladoListing), tamAplus === '970' ? 970 : 1940, (n) => setExportando({ hecho: n, total: ids.length }))
      const filas = archivos.map((a) => ({ nombre: a.nombre, peso: a.blob.size, calidad: a.calidad }))
      if (archivos.length === 1) descargarBlob(archivos[0].blob, `${nombreDeArchivo(info.nombre)}-${archivos[0].nombre}`)
      else if (archivos.length > 1) descargarBlob(await zip(archivos), `${nombreDeArchivo(info.nombre)}-listing.zip`)
      setResultado(filas)
      const total = filas.reduce((t, f) => t + f.peso, 0)
      toast.success(`${filas.length === 1 ? 'Imagen descargada' : `${filas.length} imágenes en ZIP`} · ${formatoPeso(total)}`)
    } catch (e) {
      toast.error(`No se ha podido descargar: ${(e as Error).message}`)
    } finally {
      setExportando(null)
    }
  }
  const visibles = IMAGENES.filter((i) => !ajustes[i.id]?.oculta).map((i) => i.id)

  /** La presentación en PDF para el cliente: las imágenes a 1600 px (y las A+ al doble de Amazon), equilibradas, para que el PDF pese poco */
  const [presentando, setPresentando] = useState<{ hecho: number; total: number } | null>(null)
  const presentacion = async () => {
    if (!d || !plan || !visibles.length) return
    const total = visibles.length * 2 + 2
    setPresentando({ hecho: 0, total })
    try {
      const imgs = await generarJpegs(visibles, PERFILES[1], 1600, 1940, (n) => setPresentando({ hecho: n, total }))
      const { crearPresentacion } = await import('./presentacion')
      const blob = await crearPresentacion({
        producto: info.nombre, marca: plan.producto.marca || info.marca,
        paginas: imgs.map((x, i) => {
          const img = IMAGENES.find((y) => y.id === x.id)!
          const k = CLAVE_DE_TEXTOS[x.id]
          const mensaje = k ? (plan[k] as { titular?: string }).titular : undefined
          return { id: x.id, numero: i + 1, nombre: img.nombre.replace(/^A\+ \d · /, ''), grupo: img.grupo, mensaje, jpeg: x.blob, ancho: x.ancho, alto: x.alto }
        }),
        alAvanzar: (h) => setPresentando({ hecho: visibles.length + h, total }),
      })
      descargarBlob(blob, `${nombreDeArchivo(info.nombre)}-presentacion.pdf`)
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

  const panelProducto = (
    <PanelProducto datos={datos} enlaces={enlaces} plan={plan} info={info} onInfo={setInfo} onSubir={(a) => void subir(a)} subiendo={subiendo}
      onQuitarFoto={(f) => void quitarFoto(f)} onGenerar={generar} generando={generando} onBorrar={() => setBorrar(true)} />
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
                    <Vista key={`g-${sel}`} id={sel} plan={listo.p} d={listo.d} r={listo.r} composicion={ajustes[sel]?.composicion}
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
                          <Vista ref={(v) => { vistas.current[i.id] = v }} id={i.id} plan={listo.p} d={listo.d} r={listo.r} ancho={g === 'listing' ? 112 : 172} diferir composicion={ajustes[i.id]?.composicion}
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
              {pestana === 'imagen' && plan && (
                <PanelImagen imagen={sel} nombre={nombreDeImagen(sel)} plan={plan} planIa={datos.planIa} fotos={fotos} enlaces={enlaces} escenas={datos.escenas} ajustes={ajustes[sel] ?? {}}
                  onPlan={setPlan} onAjustes={(a: AjustesDeImagen) => setAjustes({ ...ajustes, [sel]: a })} onReescribir={reescribir} onEscena={rehacerEscena}
                  onElegir={(c, ruta) => void elegir(c, { ruta })} onAprobar={(c, v) => void elegir(c, { aprobado: v })} onDescargar={() => void descargar([sel])}
                  avisos={avisos[sel] ?? []} composiciones={COMPOSICIONES[sel]} composicion={ajustes[sel]?.composicion ?? (listo ? composicionPorDefecto(sel, listo.d) : undefined)}
                  muestra={(c) => (listo ? <Vista key={`m-${sel}-${c}`} id={sel} plan={listo.p} d={listo.d} r={listo.r} ancho={124} diferir composicion={c} /> : null)}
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
            <Boton variante="primario" icono={Download} cargando={!!exportando} disabled={!visibles.length || !!presentando} onClick={() => void descargar(visibles)} className="w-full justify-center">
              {exportando ? `Preparando ${exportando.hecho} de ${exportando.total}…` : `Descargar ${visibles.length} en ZIP`}
            </Boton>
            <Boton variante="secundario" icono={Presentation} cargando={!!presentando} disabled={!visibles.length || !!exportando} onClick={() => void presentacion()} className="w-full justify-center">
              {presentando ? `Montando la presentación ${presentando.hecho} de ${presentando.total}…` : 'Presentación en PDF para el cliente'}
            </Boton>
          </div>
        }>
        <div className="-mx-4">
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

      {visor && listo && <Visor sel={sel} onSel={setSel} onCerrar={() => setVisor(false)} plan={listo.p} d={listo.d} r={listo.r} ajustes={ajustes} />}

      <Confirmacion abierto={borrar} onCambio={setBorrar} titulo="¿Borrar este producto?" descripcion="Se borran sus fotos, sus textos y todas las escenas de la IA. No se puede deshacer." palabra="BORRAR" textoConfirmar="Borrar" onConfirmar={borrarProyecto} />
    </div>
  )
}

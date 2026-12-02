'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Bot, ChevronDown, CircleAlert, CircleCheck, Clock, DownloadCloud, ExternalLink, History, Languages, Loader2, RefreshCw, RotateCcw, Send, ShieldCheck, Sparkles, TriangleAlert, X, XCircle } from 'lucide-react'
import { Boton, Confirmacion, Insignia, LineaDeTiempo, mezcla, ACENTO, type Hito } from '@/components/ui-ls'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { bloqueosDeEdicion, camposCambiados, medidasDeEdicion, MAX_VINETAS, NOMBRE_DE_CAMPO, normalizarTexto, valorDeCampo, vinetasQueSalen, type CampoFicha, type TextosFicha } from '@/lib/seo/edicion'
import type { EdicionGuardada } from '@/lib/seo/edicion-servidor'
import type { FichaGuardada } from '@/lib/seo/datos'
import { trozosNuevos } from '@/lib/seo/propuesta'
import type { ventanaDeCambio } from '@/lib/seo/tareas'
import { useDelProducto } from './useDelProducto'
import { urlProducto } from '@/lib/cumplimiento/enlaces'
import { coberturaDe } from '@/lib/seo/cobertura'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { AnilloDePuntuacion } from './TarjetaDelEstudio'
import { puntuarListing, type BloqueDePuntuacion } from '@/lib/seo/puntuacion'
import { avisosPorCampo, type AvisoDeCampo } from '@/lib/seo/diagnostico-campos'
import type { BusquedaDiagnosticada } from '@/lib/seo/embudo'
import type { ConsultaGuardada } from '@/lib/seo/datos'
import { esAjena, palabrasSinRevisar, subrayar, type AnalisisDeProducto, type ContextoDeSubrayado } from '@/lib/seo/analisis-ia'
import type { AvisoDeVigilancia, CambioRazonado } from '@/lib/seo/propuesta'
import type { PropuestaGuardada } from '@/lib/seo/propuesta-servidor'
import type { EstadoDelAnalisis } from './useAnalisisIa'
import { COLOR_DE_NIVEL, TextoSubrayado } from './TextoSubrayado'

type Issue = { message?: string; code?: string; severity?: string; attributeNames?: string[] }

/** Amazon no deja cambiar el título de esta ficha desde esta cuenta (8541 sobre item_name): choca con su catálogo. Los Item Highlights van pegados al título */
const choqueDeTitulo = (issues: readonly Issue[]) => issues.some((i) => i.code === '8541' && ((i.attributeNames ?? []).includes('item_name') || /item_name/.test(i.message ?? '')))

/** Lo que acompaña a un rechazo del servidor: la ficha viva, los campos que cambiaron en Amazon y, si es bilingüe, sus idiomas */
type Rechazo = { motivo: string; issues: Issue[]; viva?: TextosFicha | null; cambiadosEnAmazon?: CampoFicha[]; idiomas?: string[] | null }

/** Un POST que devuelve el JSON, o lanza con el motivo, las incidencias de Amazon y lo que el servidor haya leído de la ficha */
async function enviar<T>(cuerpo: unknown): Promise<T> {
  const res = await fetch('/api/seo/ediciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), cache: 'no-store' })
  const j = (await res.json().catch(() => ({}))) as T & { error?: string; issues?: Issue[]; antes?: TextosFicha | null; camposCambiadosEnAmazon?: CampoFicha[]; idiomas?: string[] | null }
  if (!res.ok) throw Object.assign(new Error(j.error ?? `Error ${res.status}`), { issues: j.issues ?? [], viva: j.antes ?? null, cambiadosEnAmazon: j.camposCambiadosEnAmazon ?? [], idiomas: j.idiomas ?? null })
  return j
}

const rechazoDe = (e: unknown, porDefecto: string): Rechazo => {
  const x = e as Partial<Rechazo>
  return { motivo: e instanceof Error ? e.message : porDefecto, issues: x.issues ?? [], viva: x.viva ?? null, cambiadosEnAmazon: x.cambiadosEnAmazon ?? [], idiomas: x.idiomas ?? null }
}

/** Para el editor: las viñetas se rellenan hasta 5 huecos, pero NUNCA se recortan (una ficha con 7 las enseña todas) */
const paraEditor = (t: { titulo?: string | null; highlights?: string | null; bullets?: string[] | null; descripcion?: string | null; backend?: string | null }): TextosFicha => {
  const bullets = t.bullets ?? []
  return {
    titulo: t.titulo ?? '',
    highlights: t.highlights ?? '',
    bullets: bullets.length >= MAX_VINETAS ? [...bullets] : [...bullets, ...Array(MAX_VINETAS - bullets.length).fill('')],
    descripcion: t.descripcion ?? '',
    backend: t.backend ?? '',
  }
}

const textosDeFicha = (f: FichaGuardada): TextosFicha => paraEditor(f)

/** La ficha viva como base, con lo que la persona ha tocado encima (lo que no ha tocado queda como está ahora en Amazon) */
function sobreLaViva(viva: TextosFicha, tocados: readonly CampoFicha[], actual: TextosFicha): TextosFicha {
  const r: TextosFicha = { ...viva, bullets: [...viva.bullets] }
  for (const c of tocados) {
    if (c === 'bullets') r.bullets = [...actual.bullets]
    else r[c] = actual[c] ?? ''
  }
  return r
}

const nombres = (campos: readonly CampoFicha[]) => campos.map((c) => NOMBRE_DE_CAMPO[c].toLowerCase()).join(', ')

const ESTADO: Record<EdicionGuardada['estado'], { texto: string; tono: TonoEstado }> = {
  validada: { texto: 'Validada, sin mandar', tono: 'azul' },
  rechazada: { texto: 'Amazon no la acepta', tono: 'rojo' },
  enviada: { texto: 'Enviada · comprobando', tono: 'ambar' },
  aplicada: { texto: 'Aplicada en la ficha', tono: 'verde' },
  no_aplicada: { texto: 'No ha quedado', tono: 'rojo' },
  parcial: { texto: 'Aplicada a medias', tono: 'ambar' },
  error: { texto: 'Error al mandar', tono: 'rojo' },
}

/**
 * EL EDITOR DE FICHA. Título, Item Highlights, viñetas, descripción y backend con los contadores de la norma de 2026 en vivo, la diferencia antes/después
 * y dos pasos a propósito: «Validar en Amazon» (VALIDATION_PREVIEW: no cambia nada) y «Aplicar» con confirmación. Cada envío queda apuntado (quién,
 * cuándo, qué dijo Amazon) y, al releer la ficha, se comprueba si de verdad ha quedado.
 */
export function EditorDeFicha({
  cuentaId,
  asin,
  mkt,
  ficha,
  ventana,
  onAplicada,
  busquedas,
  marca,
  publicidad,
  helium,
  extraHighlights,
  ia,
}: {
  cuentaId: string
  asin: string
  mkt: string | null
  ficha: FichaGuardada
  ventana: ReturnType<typeof ventanaDeCambio>
  /** Tras aplicar: lo que se ha mandado (para que la lista y las tarjetas lo puntúen ya, sin esperar a releer la ficha) */
  onAplicada?: (textos: TextosFicha, campos: CampoFicha[]) => void
  /** Las búsquedas del producto, diagnosticadas: con ellas se puntúa en vivo */
  busquedas: ReadonlyArray<BusquedaDiagnosticada<ConsultaGuardada>>
  /** La marca del producto (para el orden del título) */
  marca: string | null
  /** Lo que vende por publicidad y no está en la ficha (Marketing Test) */
  publicidad?: Array<{ termino: string; pedidos: number; faltan: string[] }>
  /** Las palabras con volumen del Cerebro de Helium 10 del producto (el mismo que usa PPC). null = no hay Cerebro subido */
  helium?: { subidoAt: string; palabras: Array<{ keyword: string; volumen: number | null }> } | null
  /** Bajo los Item Highlights: guardarlos a mano si Amazon no los da */
  extraHighlights?: React.ReactNode
  /** El análisis con IA del producto (subrayado de colores, búsquedas ajenas) y las marcas y productos de otros que se pintan de rojo */
  ia?: {
    analisis: AnalisisDeProducto | null
    estado: EstadoDelAnalisis
    error: string | null
    revisando: boolean
    revisar: (palabras: readonly string[]) => Promise<void>
    reanalizar: () => Promise<void>
    ajenas: ReadonlyArray<{ clave: string; texto: string }>
  }
}) {
  // El «original» es la ficha guardada (hasta 24 h) hasta que se valida: desde ahí, la que Amazon tiene en ese momento
  const [original, setOriginal] = useState<TextosFicha>(() => textosDeFicha(ficha))
  const [vivaLeida, setVivaLeida] = useState(false)
  const [t, setT] = useState<TextosFicha>(original)
  const [validando, setValidando] = useState(false)
  const [validada, setValidada] = useState<{ id: string | null; huella: string; campos: CampoFicha[]; avisos: string[]; issues: Issue[]; ventanaCerrada: boolean } | null>(null)
  const [rechazo, setRechazo] = useState<Rechazo | null>(null)
  const [bilingue, setBilingue] = useState<string[] | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [saltarVentana, setSaltarVentana] = useState(false)
  const historial = useDelProducto<{ ediciones: EdicionGuardada[]; sinMigracion: boolean }>(`/api/seo/ediciones?cuenta=${encodeURIComponent(cuentaId)}&asin=${asin}`)

  // Ficha nueva (otro producto o se ha vuelto a leer): se empieza de cero sobre ella
  useEffect(() => {
    const o = textosDeFicha(ficha)
    setOriginal(o)
    setT(o)
    setVivaLeida(false)
    setValidada(null)
    setRechazo(null)
    setBilingue(null)
  }, [ficha])

  const campos = useMemo(() => camposCambiados(original, t), [original, t])
  const { bloqueos } = useMemo(() => bloqueosDeEdicion(t, campos), [t, campos])
  const medidas = useMemo(() => medidasDeEdicion(t), [t])
  const huella = JSON.stringify(t)
  // Si se toca algo después de validar, hay que volver a validar
  const vigente = validada && validada.huella === huella ? validada : null
  // Lo que se va a mandar es lo que dijo el servidor al validar (no lo que calcula el navegador)
  const camposAMandar = vigente?.campos ?? campos
  const tocaTitulo = camposAMandar.includes('titulo')
  const vinetasLlenas = t.bullets.filter((b) => normalizarTexto(b)).length
  const salen = useMemo(() => (camposAMandar.includes('bullets') ? vinetasQueSalen(original, t) : []), [camposAMandar, original, t])

  const cambiar = <K extends keyof TextosFicha>(k: K, v: TextosFicha[K]) => {
    setT((x) => ({ ...x, [k]: v }))
    setRechazo(null)
  }

  /** Pone como base la ficha que Amazon tiene ahora, con lo tocado encima. Devuelve el nuevo texto del editor */
  function adoptarViva(vivaCruda: TextosFicha, tocados: readonly CampoFicha[]): TextosFicha {
    const viva = paraEditor(vivaCruda)
    const nuevo = sobreLaViva(viva, tocados, t)
    const fuera = camposCambiados(original, viva).filter((c) => !tocados.includes(c))
    if (fuera.length > 0) toast.info(`En Amazon han cambiado ${nombres(fuera)} desde la última lectura. No los has tocado: se quedan como están ahora en Amazon.`)
    setOriginal(viva)
    setT(nuevo)
    setVivaLeida(true)
    return nuevo
  }

  async function validar() {
    setValidando(true)
    setRechazo(null)
    const tocados = campos
    // Solo los campos tocados y lo que había en ellos al empezar: el servidor no pisa lo que haya cambiado en Amazon
    const antes = Object.fromEntries(tocados.map((c) => [c, original[c]]))
    try {
      const r = await enviar<{ edicion: EdicionGuardada | null; campos: CampoFicha[]; antes: TextosFicha; avisos: string[]; issues: Issue[]; ventana: { bloqueada: boolean } | null }>({ cuenta: cuentaId, accion: 'validar', asin, despues: { ...t, bullets: t.bullets.filter((b) => normalizarTexto(b)) }, campos: tocados, antes, ...(borrador ? { propuestaId: borrador.id } : {}) })
      const nuevo = r.antes ? adoptarViva(r.antes, tocados) : t
      setValidada({ id: r.edicion?.id ?? null, huella: JSON.stringify(nuevo), campos: r.campos ?? tocados, avisos: r.avisos, issues: r.issues, ventanaCerrada: Boolean(r.ventana?.bloqueada) })
      toast.success('Amazon lo acepta. Todavía no se ha cambiado nada.')
      void historial.recargar()
    } catch (e) {
      setValidada(null)
      const x = rechazoDe(e, 'No se ha podido validar.')
      if (x.idiomas && x.idiomas.length > 1) setBilingue(x.idiomas)
      setRechazo(x)
      void historial.recargar()
    } finally {
      setValidando(false)
    }
  }

  /** Tras «ha cambiado en Amazon»: la ficha de ahora como base y tus cambios encima, para que veas qué pisas antes de volver a validar */
  function traerLaViva() {
    if (!rechazo?.viva) return
    adoptarViva(rechazo.viva, campos)
    setRechazo(null)
    setValidada(null)
  }

  /** «Cargar esta versión en el editor» (Historial): lo que había antes de esa edición, solo en sus campos. Luego, el flujo de siempre */
  function cargarVersion(e: EdicionGuardada) {
    const antes = paraEditor(e.antes)
    const nuevo: TextosFicha = { ...original, bullets: [...original.bullets] }
    const vacios: CampoFicha[] = []
    for (const c of e.campos) {
      if (!valorDeCampo(antes, c)) {
        vacios.push(c)
        continue
      }
      if (c === 'bullets') nuevo.bullets = [...antes.bullets]
      else nuevo[c] = antes[c] ?? ''
    }
    setT(nuevo)
    setValidada(null)
    setRechazo(null)
    if (vacios.length > 0) toast.info(`Antes de ese cambio ${nombres(vacios)} estaba vacío: desde el ERP no se deja un campo vacío. Si hace falta, bórralo en Seller Central.`)
    else toast.success('Versión cargada en el editor. Valídala en Amazon antes de aplicarla.')
  }

  async function aplicar() {
    if (!vigente?.id) return
    try {
      const r = await enviar<{ avisos: string | null }>({ cuenta: cuentaId, accion: 'aplicar', id: vigente.id, saltarVentana })
      toast.success(r.avisos ? `Enviado a Amazon con avisos: ${r.avisos}` : 'Enviado a Amazon. En unos minutos se relee la ficha y se comprueba que ha quedado.')
      setValidada(null)
      setBorrador(null)
      void historial.recargar()
      onAplicada?.(t, camposAMandar)
    } catch (e) {
      setRechazo(rechazoDe(e, 'No se ha podido aplicar.'))
      setValidada(null)
      throw e
    }
  }

  const ediciones = historial.datos?.ediciones ?? []
  const ultimaPendiente = ediciones.find((e) => e.estado === 'enviada')

  // EN VIVO: la puntuación y lo que falla en cada campo se recalculan con cada tecla
  const puntuacion = useMemo(() => puntuarListing(t, busquedas, { marca }), [t, busquedas, marca])
  const base = useMemo(() => puntuarListing(original, busquedas, { marca }).total, [original, busquedas, marca])
  const avisos = useMemo(() => avisosPorCampo({ ...t, descripcion: t.descripcion ?? null }, puntuacion), [t, puntuacion])

  // ---------- EL SUBRAYADO DE COLORES (análisis con IA del producto) ----------
  const ctxIa = useMemo<ContextoDeSubrayado>(() => ({ palabras: ia?.analisis?.palabras ?? {}, ajenas: ia?.ajenas ?? [], marcaPropia: marca }), [ia?.analisis, ia?.ajenas, marca])
  const trozos = useMemo(
    () => ({
      titulo: subrayar(t.titulo, 'titulo', ctxIa),
      highlights: subrayar(t.highlights ?? '', 'highlights', ctxIa),
      bullets: t.bullets.map((b) => subrayar(b, 'bullets', ctxIa)),
      backend: subrayar(t.backend ?? '', 'backend', { ...ctxIa, restoDeLaFicha: [t.titulo, t.highlights ?? '', ...t.bullets].join(' ') }),
      descripcion: subrayar(t.descripcion ?? '', 'descripcion', ctxIa),
    }),
    [t, ctxIa],
  )
  const recuento = useMemo(() => {
    const todos = [...trozos.titulo, ...trozos.highlights, ...trozos.bullets.flat(), ...trozos.backend]
    const distintas = (n: string) => new Set(todos.filter((x) => x.nivel === n).map((x) => x.texto.toLowerCase())).size
    return { verde: distintas('verde'), amarillo: distintas('amarillo'), rojo: distintas('rojo') }
  }, [trozos])
  // Lo nuevo que se escribe y la IA no ha visto: se le pregunta a los 2,5 s de dejar de escribir (solo esas palabras; cada una una vez)
  useEffect(() => {
    if (!ia || ia.estado !== 'listo' || !ia.analisis) return
    const temporizador = window.setTimeout(() => {
      const nuevas = palabrasSinRevisar([t.titulo, t.highlights ?? '', ...t.bullets, t.backend ?? ''], ia.analisis?.palabras ?? {}, ia.ajenas)
      if (nuevas.length > 0) void ia.revisar(nuevas)
    }, 2500)
    return () => window.clearTimeout(temporizador)
  }, [huella, ia]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- CREAR CON IA: la IA escribe la ficha entera y se carga aquí como BORRADOR para que una persona la revise ----------
  const [creando, setCreando] = useState(false)
  const [borrador, setBorrador] = useState<{ id: string; resumen: string; cambios: CambioRazonado[]; descartado: Array<{ termino: string; porQue: string }>; vigilancia: AvisoDeVigilancia[] } | null>(null)
  const [verRazones, setVerRazones] = useState(false)
  // Un borrador de la IA pendiente de antes (de otra persona o de otro día): se ofrece cargarlo aquí
  const pendientes = useDelProducto<{ propuestas: PropuestaGuardada[] }>(`/api/seo/propuestas?cuenta=${encodeURIComponent(cuentaId)}&asin=${asin}`)
  const pendiente = (() => {
    const p = pendientes.datos?.propuestas?.[0]
    return p && p.estado === 'pendiente' && !p.caducada && p.id !== borrador?.id ? p : null
  })()
  function cargarPropuesta(propuesta: PropuestaGuardada) {
    const p = propuesta.propuesta
    const nuevo: TextosFicha = { ...original, bullets: [...original.bullets] }
    if (p.titulo?.trim()) nuevo.titulo = p.titulo
    if (p.highlights?.trim()) nuevo.highlights = p.highlights
    if (p.bullets?.some((b) => b.trim())) nuevo.bullets = paraEditor({ bullets: p.bullets }).bullets
    if (p.backend?.trim()) nuevo.backend = p.backend
    setT(nuevo)
    setValidada(null)
    setRechazo(null)
    const rz = propuesta.razonamiento
    setBorrador({ id: propuesta.id, resumen: rz.resumen, cambios: rz.cambios ?? [], descartado: rz.descartado ?? [], vigilancia: rz.vigilancia ?? [] })
    setVerRazones(false)
  }
  async function crearConIa() {
    setCreando(true)
    try {
      const r = await fetch('/api/seo/propuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta: cuentaId, asin, accion: 'proponer' }), cache: 'no-store' })
      const j = (await r.json().catch(() => ({}))) as { propuesta?: PropuestaGuardada; error?: string }
      if (!r.ok || !j.propuesta) throw new Error(j.error ?? 'La IA no ha podido escribir la ficha.')
      cargarPropuesta(j.propuesta)
      void pendientes.recargar()
      toast.success('La IA ha escrito la ficha. Revísala: lo que salga en rojo o amarillo, corrígelo antes de mandarla.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'La IA no ha podido escribir la ficha.')
    } finally {
      setCreando(false)
    }
  }
  function descartarBorrador() {
    const id = borrador?.id
    setBorrador(null)
    setT({ ...original, bullets: [...original.bullets] })
    setValidada(null)
    setRechazo(null)
    if (id) void fetch('/api/seo/propuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta: cuentaId, accion: 'descartar', id }) }).then(() => pendientes.recargar()).catch(() => undefined)
    toast.info('Borrador de la IA descartado: el editor vuelve a la ficha de Amazon.')
  }
  function descartarPendiente(id: string) {
    void fetch('/api/seo/propuestas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta: cuentaId, accion: 'descartar', id }) }).then(() => pendientes.recargar()).catch(() => undefined)
  }

  // Dónde está el cursor: una palabra pulsada a la derecha se mete ahí
  const foco = useRef<{ campo: 'titulo' | 'highlights' | 'backend' | 'descripcion' | number; el: HTMLTextAreaElement } | null>(null)
  const enfocar = (campo: 'titulo' | 'highlights' | 'backend' | 'descripcion' | number) => (e: React.FocusEvent<HTMLTextAreaElement>) => {
    foco.current = { campo, el: e.currentTarget }
  }
  function meterPalabra(palabra: string) {
    const f = foco.current ?? { campo: 'backend' as const, el: null as unknown as HTMLTextAreaElement }
    const valor = typeof f.campo === 'number' ? t.bullets[f.campo] ?? '' : ((t[f.campo] as string | null | undefined) ?? '')
    const pos = f.el && document.activeElement === f.el ? f.el.selectionStart : valor.length
    const antes = valor.slice(0, pos)
    const despues = valor.slice(pos)
    const nuevo = `${antes}${antes && !/\s$/.test(antes) ? ' ' : ''}${palabra}${despues && !/^\s/.test(despues) ? ' ' : ''}${despues}`
    if (typeof f.campo === 'number') cambiar('bullets', t.bullets.map((x, k) => (k === f.campo ? nuevo : x)))
    else cambiar(f.campo, nuevo)
    toast.success(`«${palabra}» añadida ${typeof f.campo === 'number' ? `a la viñeta ${f.campo + 1}` : f.campo === 'titulo' ? 'al título' : f.campo === 'highlights' ? 'a los Item Highlights' : f.campo === 'descripcion' ? 'a la descripción' : 'al backend'}.`)
  }

  /** «Enviar a Amazon»: valida (sin guardar nada) y, si Amazon lo acepta, pide la confirmación */
  const urlAmazon = mkt ? urlProducto(mkt, asin) : null
  const [enviarTrasValidar, setEnviarTrasValidar] = useState(false)
  useEffect(() => {
    if (!enviarTrasValidar) return
    if (vigente?.id) {
      setEnviarTrasValidar(false)
      setConfirmar(true)
    } else if (rechazo || (vigente && !vigente.id)) setEnviarTrasValidar(false)
  }, [enviarTrasValidar, vigente, rechazo])
  /**
   * Tras un 8541 sobre el título: el título y los Item Highlights vuelven a lo que tiene Amazon y se manda lo demás (lo que hacía Patricia a mano, 2 dic
   * 2026). Se vuelve a validar en el render siguiente, con el texto ya cambiado.
   */
  const [reenviar, setReenviar] = useState(false)
  const otrosCampos = campos.filter((c) => c !== 'titulo' && c !== 'highlights')
  function mandarSinTitulo() {
    setT((x) => ({ ...x, titulo: original.titulo, highlights: original.highlights }))
    setRechazo(null)
    setReenviar(true)
  }
  useEffect(() => {
    if (!reenviar) return
    setReenviar(false)
    void enviarAAmazon()
  }, [reenviar]) // eslint-disable-line react-hooks/exhaustive-deps
  async function enviarAAmazon() {
    if (vigente?.id) return setConfirmar(true)
    setEnviarTrasValidar(true)
    await validar()
  }

  const ZONA = { titulo: 'título', highlights: 'highlights', bullets: 'viñetas', backend: 'backend', descripcion: 'descripción' } as const
  const [verDescripcion, setVerDescripcion] = useState(false)
  const [verCambios, setVerCambios] = useState(false)
  const delta = puntuacion.total - base

  return (
    <section className="relative overflow-hidden rounded-[18px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
      {/* Cabecera: la nota en vivo, lo que ha cambiado y el botón de enviar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-3">
        <ImagenDeProducto asin={asin} mkt={mkt} lado={44} redondeo={10} />
        <AnilloDePuntuacion valor={puntuacion.total} lado={52} grosor={6} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-[var(--ls-t1)]">
            Editor SEO de la ficha
            <AnimatePresence mode="popLayout">
              {delta !== 0 && (
                <motion.span key={delta} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="rounded-full px-[7px] py-[1px] text-[11px] font-semibold tabular-nums" style={{ color: delta > 0 ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo, background: mezcla(delta > 0 ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo, 14) }}>
                  {delta > 0 ? '+' : ''}
                  {delta} sobre la de Amazon
                </motion.span>
              )}
            </AnimatePresence>
            {campos.length > 0 && <Insignia tono="azul" tamano="sm">{campos.length} {campos.length === 1 ? 'campo cambiado' : 'campos cambiados'}</Insignia>}
          </div>
          <div className="text-[12px] text-[var(--ls-t4)]">
            {puntuacion.siguientes[0] ? (
              <>
                Lo que más suma: <span className="text-[var(--ls-t2)]">{puntuacion.siguientes[0].texto}</span> <b style={{ color: COLOR_ESTADO.verde }}>+{puntuacion.siguientes[0].puntos}</b>
              </>
            ) : (
              'Escribe y la nota se mueve al momento. Nada llega a Amazon hasta que pulses «Enviar a Amazon».'
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {urlAmazon && (
            <a href={urlAmazon} target="_blank" rel="noreferrer" className="inline-flex h-[34px] items-center gap-[6px] rounded-[10px] border border-[var(--ls-linea)] px-3 text-[12.5px] font-medium text-[var(--ls-t2)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" title="Abrir el listing en Amazon (para ver o copiar lo que tiene, como los Item Highlights)">
              <ExternalLink className="h-[14px] w-[14px]" /> Ver en Amazon
            </a>
          )}
          <Boton variante="secundario" icono={Sparkles} cargando={creando} disabled={!!bilingue || creando} onClick={() => void crearConIa()} title="La IA escribe título, Item Highlights, viñetas y backend con las búsquedas de este producto y sus datos en Amazon, se revisa y se corrige sola (1-2 minutos). Se carga aquí para que lo revises: no se manda nada solo.">
            {creando ? 'Escribiendo y revisando…' : borrador ? 'Otra versión con IA' : 'Crear con IA'}
          </Boton>
          <Boton variante="fantasma" icono={RotateCcw} disabled={campos.length === 0} onClick={() => { setT({ ...original, bullets: [...original.bullets] }); setValidada(null); setRechazo(null); setBorrador(null) }}>
            Deshacer
          </Boton>
          <Boton variante="primario" icono={Send} cargando={validando} disabled={!!bilingue || campos.length === 0 || bloqueos.length > 0} onClick={() => void enviarAAmazon()} title={bloqueos[0] ?? 'Valida en Amazon (sin guardar nada) y, si lo acepta, pide confirmación'}>
            Enviar a Amazon
          </Boton>
        </div>
      </div>

      {ultimaPendiente && (
        <p className="flex items-start gap-2 px-4 py-2 text-[12.5px]" style={{ color: COLOR_ESTADO.ambar, background: mezcla(COLOR_ESTADO.ambar, 8) }}>
          <Clock className="mt-[2px] h-[13px] w-[13px] shrink-0" /> Hay un cambio enviado el {new Date(ultimaPendiente.enviadaAt ?? ultimaPendiente.createdAt).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} esperando a verse en la ficha. Se comprueba solo cada 20 minutos.
        </p>
      )}

      {creando && (
        <div className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-3 text-[12.5px]" style={{ background: mezcla(COLOR_ESTADO.violeta, 7) }}>
          <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin" style={{ color: COLOR_ESTADO.violeta }} />
          <span className="text-[var(--ls-t2)]">
            <b className="text-[var(--ls-t1)]">La IA está escribiendo la ficha</b> con las búsquedas de este producto, sin las de otros productos ni marcas de la competencia. Tarda entre 20 y 60 segundos.
          </span>
        </div>
      )}

      {pendiente && !borrador && !creando && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-[10px] text-[12.5px]" style={{ background: mezcla(COLOR_ESTADO.violeta, 6) }}>
          <Bot className="h-[15px] w-[15px] shrink-0" style={{ color: COLOR_ESTADO.violeta }} />
          <span className="min-w-0 flex-1 text-[var(--ls-t2)]">
            Hay un borrador de la IA del {new Date(pendiente.creadaAt).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} sin revisar.
          </span>
          <Boton variante="secundario" tamano="sm" icono={Sparkles} onClick={() => cargarPropuesta(pendiente)}>
            Cargarlo en el editor
          </Boton>
          <Boton variante="fantasma" tamano="sm" icono={X} onClick={() => descartarPendiente(pendiente.id)}>
            Descartarlo
          </Boton>
        </div>
      )}

      {borrador && !creando && (
        <div className="border-b border-[var(--ls-linea)] px-4 py-3" style={{ background: mezcla(COLOR_ESTADO.violeta, 7) }}>
          <div className="flex flex-wrap items-start gap-3">
            <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px]" style={{ background: mezcla(COLOR_ESTADO.violeta, 18), color: COLOR_ESTADO.violeta }}>
              <Bot className="h-[16px] w-[16px]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[var(--ls-t1)]">Borrador de la IA: revísalo antes de mandarlo</div>
              <div className="mt-[2px] text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">{borrador.resumen}</div>
              <div className="mt-[6px] flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--ls-t3)]">
                <span>Mira lo subrayado en <b style={{ color: COLOR_DE_NIVEL.rojo }}>rojo</b> (no puede ir) y en <b style={{ color: COLOR_DE_NIVEL.amarillo }}>amarillo</b> (flojo) y corrígelo. Cuando esté bien, «Enviar a Amazon».</span>
                <button type="button" onClick={() => setVerRazones((v) => !v)} className="inline-flex items-center gap-1 font-medium text-[var(--ls-t2)] hover:text-[var(--ls-t1)]" aria-expanded={verRazones}>
                  <ChevronDown className="h-[13px] w-[13px] transition-transform" style={{ transform: verRazones ? 'rotate(180deg)' : undefined }} /> Por qué ha cambiado cada cosa
                </button>
              </div>
              {borrador.vigilancia.length > 0 && (
                <ul className="mt-2 flex flex-col gap-[3px]">
                  {borrador.vigilancia.map((a) => (
                    <li key={a.texto} className="flex items-start gap-2 text-[12px] leading-[1.45]" style={{ color: a.nivel === 'rojo' ? COLOR_ESTADO.rojo : COLOR_ESTADO.ambar }}>
                      <TriangleAlert className="mt-[2px] h-[12px] w-[12px] shrink-0" />
                      <span className="text-[var(--ls-t2)]">{a.texto}</span>
                    </li>
                  ))}
                </ul>
              )}
              <AnimatePresence initial={false}>
                {verRazones && (
                  <motion.div key="razones" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-2 flex flex-col gap-[6px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3">
                      {borrador.cambios.map((c, i) => (
                        <div key={i} className="text-[12px] leading-[1.45]">
                          <span className="font-semibold text-[var(--ls-t1)]">{c.campo === 'titulo' ? 'Título' : c.campo === 'highlights' ? 'Item Highlights' : c.campo === 'bullets' ? 'Viñetas' : 'Backend'}: </span>
                          <span className="text-[var(--ls-t2)]">{c.que}</span>
                          {c.porQue && <span className="text-[var(--ls-t4)]"> · {c.porQue}</span>}
                        </div>
                      ))}
                      {borrador.descartado.length > 0 && (
                        <div className="mt-1 text-[12px] leading-[1.45] text-[var(--ls-t3)]">
                          <span className="font-semibold text-[var(--ls-t2)]">Dejado fuera a propósito: </span>
                          {borrador.descartado.slice(0, 12).map((d) => `${d.termino} (${d.porQue})`).join(' · ')}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Boton variante="fantasma" tamano="sm" icono={X} onClick={descartarBorrador}>
              Descartar borrador
            </Boton>
          </div>
        </div>
      )}

      {bilingue ? (
        <div className="m-4 flex items-start gap-3 rounded-[14px] border px-4 py-3 text-[12.5px] leading-[1.5]" style={{ borderColor: mezcla(COLOR_ESTADO.ambar, 40), background: mezcla(COLOR_ESTADO.ambar, 6) }}>
          <Languages className="mt-[2px] h-[15px] w-[15px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--ls-t1)]">Esta ficha está en dos idiomas ({bilingue.join(' y ')}) en este país</div>
            <div className="mt-[2px] text-[var(--ls-t3)]">Edítala en Seller Central. Desde aquí se mandaría un solo idioma y Amazon borraría el otro. Los textos que ves en la pestaña son los de {bilingue[0]}.</div>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)]">
          {/* ---------- los campos, con lo que falla justo debajo ---------- */}
          <div className="flex min-w-0 flex-col gap-4 p-4">
            <Campo etiqueta="Título" medida={medidas[0]} cambiado={campos.includes('titulo')}>
              <TextoSubrayado value={t.titulo} onChange={(v) => cambiar('titulo', v)} onFocus={enfocar('titulo')} trozos={trozos.titulo} unaLinea etiquetaAria="Título" />
              <Avisos lista={avisos.titulo} />
            </Campo>
            <Campo etiqueta="Item Highlights" medida={medidas[1]} cambiado={campos.includes('highlights')}>
              <TextoSubrayado value={t.highlights ?? ''} onChange={(v) => cambiar('highlights', v)} onFocus={enfocar('highlights')} trozos={trozos.highlights} unaLinea etiquetaAria="Item Highlights" placeholder="Lo que no cabe en el título (formato, cantidad, material). Se indexa como el título." />
              <Avisos lista={avisos.highlights} />
              {urlAmazon && !ficha.origenHighlights && (
                <a href={urlAmazon} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-[11.5px] font-medium text-[var(--ls-acc)] hover:underline">
                  <ExternalLink className="h-3 w-3" /> Abrir el listing en Amazon para copiar sus Item Highlights
                </a>
              )}
              {extraHighlights}
            </Campo>
            <Campo etiqueta="Viñetas" medida={medidas[2]} cambiado={campos.includes('bullets')}>
              <div className="flex flex-col gap-[6px]">
                {original.bullets.filter((b) => normalizarTexto(b)).length > MAX_VINETAS && (
                  <p className="flex items-start gap-2 rounded-[10px] px-3 py-2 text-[12px] leading-[1.45]" style={{ color: COLOR_ESTADO.ambar, background: mezcla(COLOR_ESTADO.ambar, 10) }}>
                    <TriangleAlert className="mt-[2px] h-[13px] w-[13px] shrink-0" />
                    <span>
                      Esta ficha tiene {original.bullets.filter((b) => normalizarTexto(b)).length} viñetas y el ERP trabaja con {MAX_VINETAS}. Si solo cambias otros campos, las viñetas no se tocan. Para cambiarlas, quita antes a mano las que sobren (×){vinetasLlenas > MAX_VINETAS ? `: sobran ${vinetasLlenas - MAX_VINETAS}.` : '.'}
                    </span>
                  </p>
                )}
                {t.bullets.map((b, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="mt-[9px] w-4 shrink-0 text-right text-[11px] tabular-nums text-[var(--ls-t4)]">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <TextoSubrayado value={b} onChange={(v) => cambiar('bullets', t.bullets.map((x, k) => (k === i ? v : x)))} onFocus={enfocar(i)} trozos={trozos.bullets[i] ?? []} unaLinea etiquetaAria={`Viñeta ${i + 1}`} />
                    </div>
                    {t.bullets.length > MAX_VINETAS && (
                      <button type="button" aria-label={`Quitar la viñeta ${i + 1}`} title="Quitar esta viñeta" onClick={() => cambiar('bullets', t.bullets.filter((_, k) => k !== i))} className="mt-[6px] grid h-[28px] w-[28px] shrink-0 place-items-center rounded-[8px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
                        <X className="h-[14px] w-[14px]" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <Avisos lista={avisos.bullets} />
            </Campo>
            <Campo etiqueta="Backend (palabras clave ocultas)" medida={medidas[4]} cambiado={campos.includes('backend')}>
              <TextoSubrayado value={t.backend ?? ''} onChange={(v) => cambiar('backend', v)} onFocus={enfocar('backend')} trozos={trozos.backend} unaLinea mono etiquetaAria="Backend" />
              <Avisos lista={avisos.backend} />
            </Campo>
            <div>
              <button type="button" onClick={() => setVerDescripcion((v) => !v)} className="flex items-center gap-1 text-[12.5px] font-medium text-[var(--ls-t2)] hover:text-[var(--ls-t1)]" aria-expanded={verDescripcion}>
                <ChevronDown className="h-[13px] w-[13px] transition-transform" style={{ transform: verDescripcion ? 'rotate(180deg)' : undefined }} /> Descripción ({medidas[3].valor.toLocaleString('es-ES')} / {medidas[3].limite.toLocaleString('es-ES')} {medidas[3].unidad}){campos.includes('descripcion') ? ' · cambiada' : ''}
              </button>
              {verDescripcion && (
                <div className="mt-2">
                  <TextoSubrayado value={t.descripcion ?? ''} onChange={(v) => cambiar('descripcion', v)} onFocus={enfocar('descripcion')} trozos={trozos.descripcion} minFilas={5} etiquetaAria="Descripción" />
                </div>
              )}
            </div>
          </div>

          {/* ---------- el diagnóstico en vivo, a la derecha y siempre a la vista ---------- */}
          <aside className="flex min-w-0 flex-col gap-3 border-t border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-sup2)_45%,transparent)] p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto lg:border-l lg:border-t-0">
            {ia && <TarjetaDeLaIa ia={ia} recuento={recuento} />}

            <div className="flex flex-col gap-[7px]">
              {puntuacion.bloques.map((b, i) => (
                <BarraDeBloque key={b.id} b={b} i={i} />
              ))}
            </div>

            {puntuacion.siguientes.length > 1 && (
              <div className="rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3">
                <div className="mb-1 text-[12px] font-semibold text-[var(--ls-t1)]">Lo siguiente</div>
                {puntuacion.siguientes.map((x) => (
                  <div key={x.texto} className="flex items-start gap-2 py-[3px] text-[12px] leading-[1.45] text-[var(--ls-t2)]">
                    <span className="mt-[1px] shrink-0 rounded-full px-[6px] text-[10.5px] font-semibold tabular-nums" style={{ color: COLOR_ESTADO.verde, background: mezcla(COLOR_ESTADO.verde, 13) }}>+{x.puntos}</span>
                    {x.texto}
                  </div>
                ))}
              </div>
            )}

            {puntuacion.palabras.length > 0 && (
              <div>
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--ls-t1)]">
                  Palabras que pesan <span className="font-normal text-[var(--ls-t4)]">· pulsa una para meterla donde tengas el cursor</span>
                </div>
                <div className="flex flex-wrap gap-[5px]">
                  {puntuacion.palabras.map((x) => (
                    <button
                      key={x.raiz}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => meterPalabra(x.palabra)}
                      title={`${x.compras.toLocaleString('es-ES')} compras detrás${x.donde ? ` · está en ${ZONA[x.donde]}` : ' · no está en ninguna parte'}`}
                      className="inline-flex items-center gap-1 rounded-full border px-[8px] py-[2px] text-[11.5px] transition-colors"
                      style={x.donde === 'titulo' || x.donde === 'highlights' ? { borderColor: mezcla(COLOR_ESTADO.verde, 45), color: COLOR_ESTADO.verde, background: mezcla(COLOR_ESTADO.verde, 10) } : x.donde ? { borderColor: mezcla(COLOR_ESTADO.azul, 40), color: COLOR_ESTADO.azul } : { borderColor: 'var(--ls-linea)', color: 'var(--ls-t3)' }}
                    >
                      {x.donde ? <CircleCheck className="h-3 w-3" /> : <span className="text-[11px]">+</span>}
                      {x.palabra}
                      {x.donde && x.donde !== 'titulo' && <span className="text-[9.5px] opacity-70">{ZONA[x.donde]}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {helium !== undefined && (
              <div>
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--ls-t1)]">
                  De Helium 10{' '}
                  <span className="font-normal text-[var(--ls-t4)]">{helium ? `· Cerebro del ${new Date(helium.subidoAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} (el mismo que usa PPC) · pulsa para meterla` : '· sin Cerebro: súbelo en la pestaña Helium 10 y sirve también para PPC'}</span>
                </div>
                {helium && helium.palabras.length > 0 && (
                  <div className="flex flex-wrap gap-[5px]">
                    {helium.palabras.map((x) => {
                      const dentro = coberturaDe(x.keyword, { titulo: t.titulo, bullets: t.bullets, backend: t.backend, highlights: t.highlights ?? null, descripcion: t.descripcion ?? null }).faltan.length === 0
                      return (
                        <button
                          key={x.keyword}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => meterPalabra(x.keyword)}
                          title={`${(x.volumen ?? 0).toLocaleString('es-ES')} búsquedas al mes (Helium 10)${dentro ? ' · ya está en la ficha' : ''}`}
                          className="inline-flex items-center gap-1 rounded-full border px-[8px] py-[2px] text-[11.5px] transition-colors"
                          style={dentro ? { borderColor: mezcla(COLOR_ESTADO.verde, 45), color: COLOR_ESTADO.verde } : { borderColor: mezcla(COLOR_ESTADO.violeta, 40), color: COLOR_ESTADO.violeta }}
                        >
                          {dentro ? <CircleCheck className="h-3 w-3" /> : <span className="text-[11px]">+</span>}
                          {x.keyword}
                          <span className="text-[9.5px] tabular-nums opacity-70">{(x.volumen ?? 0) >= 1000 ? `${Math.round((x.volumen ?? 0) / 100) / 10}k` : x.volumen}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {puntuacion.busquedas.length > 0 && (
              <div>
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--ls-t1)]">
                  Búsquedas del producto <span className="font-normal text-[var(--ls-t4)]">· {puntuacion.busquedas.filter((b) => b.enTitulo).length} en el título · {puntuacion.busquedas.filter((b) => b.enFicha).length} de {puntuacion.busquedas.length} en la ficha</span>
                </div>
                <div className="flex flex-col">
                  {puntuacion.busquedas.slice(0, 10).map((b) => {
                    const color = b.enTitulo ? COLOR_ESTADO.verde : b.enFicha ? COLOR_ESTADO.azul : 'var(--ls-t4)'
                    return (
                      <div key={b.consulta} className="flex items-center gap-2 border-t border-[var(--ls-linea)] py-[4px] text-[12px] first:border-t-0">
                        <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: color }} />
                        <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]" title={b.consulta}>{b.consulta}</span>
                        <span className="shrink-0 text-[11px]" style={{ color }}>{b.enTitulo ? 'título' : b.enFicha ? 'ficha' : `falta: ${b.faltan.join(' ')}`}</span>
                        <span className="w-[44px] shrink-0 text-right text-[11px] tabular-nums text-[var(--ls-t4)]">{b.compras.toLocaleString('es-ES')}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {(publicidad?.length ?? 0) > 0 && (
              <div>
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--ls-t1)]">Vende por publicidad y no está en la ficha</div>
                {publicidad!.slice(0, 5).map((x) => (
                  <div key={x.termino} className="flex items-center gap-2 border-t border-[var(--ls-linea)] py-[4px] text-[12px] first:border-t-0">
                    <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]">{x.termino}</span>
                    <span className="shrink-0 text-[11px]" style={{ color: COLOR_ESTADO.ambar }}>falta: {x.faltan.join(' ')}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--ls-t4)]">{x.pedidos} ped.</span>
                  </div>
                ))}
              </div>
            )}

            {(ficha.issues?.length ?? 0) > 0 && (
              <div>
                <div className="mb-[6px] text-[12px] font-semibold text-[var(--ls-t1)]">Lo que dice Amazon de este listing</div>
                {ficha.issues!.slice(0, 4).map((i, k) => (
                  <div key={k} className="flex items-start gap-2 py-[3px] text-[11.5px] leading-[1.45] text-[var(--ls-t2)]">
                    <span className="mt-[5px] h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: i.severity === 'ERROR' ? COLOR_ESTADO.rojo : COLOR_ESTADO.ambar }} />
                    <span className="line-clamp-2" title={i.message}>{i.message}</span>
                  </div>
                ))}
              </div>
            )}

            {rechazo && (
              <div className="rounded-[12px] border px-3 py-[10px] text-[12.5px] leading-[1.5]" style={{ borderColor: mezcla(COLOR_ESTADO.rojo, 40), background: mezcla(COLOR_ESTADO.rojo, 6) }}>
                <div className="flex items-center gap-2 font-semibold" style={{ color: COLOR_ESTADO.rojo }}>
                  <CircleAlert className="h-[14px] w-[14px]" /> No se ha mandado
                </div>
                <div className="mt-1 text-[var(--ls-t2)]">{rechazo.motivo}</div>
                {rechazo.issues.slice(0, 6).map((i, k) => (
                  <div key={k} className="text-[12px] text-[var(--ls-t3)]">· {i.message ?? i.code}</div>
                ))}
                {rechazo.viva && (rechazo.cambiadosEnAmazon?.length ?? 0) > 0 && (
                  <div className="mt-2">
                    <Boton variante="secundario" tamano="sm" icono={DownloadCloud} onClick={traerLaViva}>
                      Traer la ficha de Amazon y mantener mis cambios
                    </Boton>
                  </div>
                )}
                {choqueDeTitulo(rechazo.issues) && (campos.includes('titulo') || campos.includes('highlights')) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {otrosCampos.length > 0 ? (
                      <Boton variante="secundario" tamano="sm" icono={Send} onClick={mandarSinTitulo}>
                        Mandar sin título ni Item Highlights
                      </Boton>
                    ) : null}
                    <span className="text-[11.5px] text-[var(--ls-t4)]">
                      {otrosCampos.length > 0 ? `Se manda lo demás (${nombres(otrosCampos)}); el título y los highlights se quedan como están en Amazon.` : 'Solo has cambiado el título o los highlights, y Amazon no deja cambiarlos desde esta cuenta.'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {vigente && (
              <div className="rounded-[12px] border px-3 py-[10px] text-[12.5px] leading-[1.5]" style={{ borderColor: mezcla(COLOR_ESTADO.verde, 40), background: mezcla(COLOR_ESTADO.verde, 6) }}>
                <div className="flex items-center gap-2 font-semibold" style={{ color: COLOR_ESTADO.verde }}>
                  <ShieldCheck className="h-[14px] w-[14px]" /> Amazon lo acepta (validado sin guardar)
                </div>
                <div className="mt-1 text-[var(--ls-t2)]">Se mandará: {nombres(vigente.campos)}. El resto de la ficha no se toca.</div>
                {[...vigente.avisos, ...vigente.issues.map((i) => i.message ?? '')].filter(Boolean).map((a) => (
                  <div key={a} className="mt-1 text-[12px] text-[var(--ls-t3)]">· {a}</div>
                ))}
                {!vigente.id && <div className="mt-1 text-[12px]" style={{ color: COLOR_ESTADO.ambar }}>Para aplicar desde aquí falta lanzar la migración 312 en Supabase.</div>}
              </div>
            )}

            {campos.length > 0 && (
              <div>
                <button type="button" onClick={() => setVerCambios((v) => !v)} className="flex items-center gap-1 text-[12px] font-medium text-[var(--ls-t2)] hover:text-[var(--ls-t1)]" aria-expanded={verCambios}>
                  <ChevronDown className="h-[13px] w-[13px] transition-transform" style={{ transform: verCambios ? 'rotate(180deg)' : undefined }} /> Antes y después ({campos.length})
                </button>
                {verCambios && (
                  <div className="mt-2 flex flex-col gap-3">
                    <p className="text-[11.5px] text-[var(--ls-t4)]">{vivaLeida ? '«Antes» es lo que Amazon tiene ahora mismo (leído al validar).' : `«Antes» es la ficha leída ${new Date(ficha.leidaAt).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`}</p>
                    {campos.map((c) => (
                      <Diferencia key={c} campo={c} antes={original} despues={t} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {bloqueos.length > 0 && (
              <ul className="flex flex-col gap-1 text-[12px]">
                {bloqueos.map((b) => (
                  <li key={b} className="flex items-start gap-2" style={{ color: COLOR_ESTADO.rojo }}>
                    <XCircle className="mt-[2px] h-[13px] w-[13px] shrink-0" /> {b}
                  </li>
                ))}
              </ul>
            )}
            {ventana?.bloqueada && tocaTitulo && (
              <p className="text-[12px] leading-[1.45]" style={{ color: COLOR_ESTADO.ambar }}>
                El título se cambió el {ventana.ultimo}: el SOP pide 30 días entre cambios (desde el {ventana.puedeDesde}). Puedes mandarlo igual confirmándolo.
              </p>
            )}
          </aside>
        </div>
      )}

      <div className="border-t border-[var(--ls-linea)] px-4 pb-3">
        <Historial ediciones={ediciones} cargando={historial.cargando && !historial.datos} sinMigracion={Boolean(historial.datos?.sinMigracion)} onCargar={bilingue ? undefined : cargarVersion} />
      </div>

      <Confirmacion
        abierto={confirmar}
        onCambio={(v) => {
          setConfirmar(v)
          if (!v) setSaltarVentana(false)
        }}
        titulo="¿Cambiar la ficha del cliente en Amazon?"
        descripcion={`Amazon lo ha validado. Se mandan ${nombres(camposAMandar)} (el resto de la ficha no se toca). Amazon lo procesa en unos minutos; después el ERP relee la ficha y comprueba que ha quedado.`}
        palabra={ventana?.bloqueada && tocaTitulo ? 'APLICAR' : null}
        tono="normal"
        textoConfirmar="Sí, cambiar la ficha"
        onConfirmar={async () => {
          if (ventana?.bloqueada && tocaTitulo && !saltarVentana) throw new Error('Marca la casilla del SOP')
          await aplicar()
        }}
      >
        {salen.length > 0 && (
          <div className="mb-2 rounded-[10px] px-3 py-2 text-[12.5px] leading-[1.45]" style={{ color: 'var(--ls-t2)', background: mezcla(COLOR_ESTADO.rojo, 7) }}>
            <div className="font-semibold" style={{ color: COLOR_ESTADO.rojo }}>
              Se {salen.length === 1 ? 'borra esta viñeta' : `borran estas ${salen.length} viñetas`} de la ficha:
            </div>
            {salen.map((b, i) => (
              <div key={i} className="mt-1 line-clamp-2 text-[12px] text-[var(--ls-t3)]">· {b}</div>
            ))}
          </div>
        )}
        {ventana?.bloqueada && tocaTitulo && (
          <label className="flex items-start gap-2 text-[12.5px] text-[var(--ls-t2)]">
            <input type="checkbox" checked={saltarVentana} onChange={(e) => setSaltarVentana(e.target.checked)} className="mt-[3px] h-4 w-4" />
            Sé que el título se cambió hace menos de 30 días y lo mando igual (queda apuntado).
          </label>
        )}
      </Confirmacion>
    </section>
  )
}

/** Lo que ha visto la IA de este producto: qué búsquedas son de otro producto o de otra marca, y cuántas palabras de la ficha son buenas, flojas o no pueden ir */
function TarjetaDeLaIa({ ia, recuento }: { ia: NonNullable<Parameters<typeof EditorDeFicha>[0]['ia']>; recuento: { verde: number; amarillo: number; rojo: number } }) {
  const [verAjenas, setVerAjenas] = useState(false)
  const ajenas = (ia.analisis?.busquedas ?? []).filter((b) => esAjena(b.tipo))
  const nombres = [...new Set(ajenas.map((b) => b.nombre).filter((n): n is string => !!n))]
  return (
    <div className="rounded-[12px] border p-3" style={{ borderColor: mezcla(COLOR_ESTADO.violeta, 35), background: mezcla(COLOR_ESTADO.violeta, 5) }}>
      <div className="flex items-center gap-2">
        <Bot className="h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.violeta }} />
        <span className="text-[12.5px] font-semibold text-[var(--ls-t1)]">Revisión de la IA</span>
        <span className="ml-auto flex items-center gap-2 text-[11px] text-[var(--ls-t4)]">
          {(ia.estado === 'analizando' || ia.estado === 'cargando' || ia.revisando) && <Loader2 className="h-3 w-3 animate-spin" />}
          {ia.estado === 'analizando' ? 'leyendo las búsquedas…' : ia.revisando ? 'revisando lo nuevo…' : ia.analisis ? `hecha ${new Date(ia.analisis.hechoAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : ''}
          {ia.estado === 'listo' && (
            <button type="button" onClick={() => void ia.reanalizar()} title="Volver a analizar las búsquedas y las palabras de este producto" className="grid h-[22px] w-[22px] place-items-center rounded-[6px] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]">
              <RefreshCw className="h-3 w-3" />
            </button>
          )}
        </span>
      </div>
      {ia.estado === 'sin-migracion' ? (
        <p className="mt-1 text-[12px] leading-[1.45]" style={{ color: COLOR_ESTADO.ambar }}>Falta lanzar la migración 370 en Supabase: sin ella no hay subrayado de la IA.</p>
      ) : ia.estado === 'error' ? (
        <p className="mt-1 text-[12px] leading-[1.45]" style={{ color: COLOR_ESTADO.rojo }}>{ia.error}</p>
      ) : !ia.analisis ? (
        <p className="mt-1 text-[12px] leading-[1.45] text-[var(--ls-t3)]">La IA está leyendo las búsquedas de este producto para saber cuáles son suyas y qué palabras le van. Tarda unos segundos.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
            {(['verde', 'amarillo', 'rojo'] as const).map((n) => (
              <span key={n} className="inline-flex items-center gap-[5px] text-[var(--ls-t2)]">
                <span className="h-[8px] w-[8px] rounded-full" style={{ background: COLOR_DE_NIVEL[n] }} />
                <b className="tabular-nums text-[var(--ls-t1)]">{recuento[n]}</b> {n === 'verde' ? 'buenas' : n === 'amarillo' ? 'flojas' : 'no pueden ir'}
              </span>
            ))}
          </div>
          {ajenas.length > 0 && (
            <div className="mt-2 text-[12px] leading-[1.45] text-[var(--ls-t3)]">
              <button type="button" onClick={() => setVerAjenas((v) => !v)} className="inline-flex items-center gap-1 text-left font-medium text-[var(--ls-t2)] hover:text-[var(--ls-t1)]" aria-expanded={verAjenas}>
                <ChevronDown className="h-[13px] w-[13px] shrink-0 transition-transform" style={{ transform: verAjenas ? 'rotate(180deg)' : undefined }} />
                {ajenas.length} {ajenas.length === 1 ? 'búsqueda es' : 'búsquedas son'} de otro producto o marca: no se recomiendan
              </button>
              {nombres.length > 0 && !verAjenas && <div className="mt-[2px] truncate text-[11.5px] text-[var(--ls-t4)]">{nombres.slice(0, 8).join(' · ')}</div>}
              {verAjenas && (
                <div className="mt-1 flex flex-col">
                  {ajenas.slice(0, 30).map((b) => (
                    <div key={b.q} className="flex items-baseline gap-2 border-t border-[var(--ls-linea)] py-[3px] first:border-t-0">
                      <span className="min-w-0 flex-1 truncate text-[var(--ls-t2)]" title={b.q}>{b.q}</span>
                      <span className="shrink-0 truncate text-[11px] text-[var(--ls-t4)]" title={b.motivo ?? undefined}>{b.nombre ?? (b.tipo === 'marca_ajena' ? 'otra marca' : 'otro producto')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Lo que falla en un campo, justo debajo de él (cambia con cada tecla) */
function Avisos({ lista }: { lista: AvisoDeCampo[] }) {
  if (lista.length === 0) return null
  return (
    <ul className="mt-[2px] flex flex-col gap-[2px]">
      {lista.map((a) => (
        <motion.li key={a.texto} layout initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-[6px] text-[11.5px] leading-[1.45]" style={{ color: a.tono === 'mal' ? COLOR_ESTADO.rojo : a.tono === 'aviso' ? COLOR_ESTADO.ambar : COLOR_ESTADO.verde }}>
          {a.tono === 'bien' ? <CircleCheck className="mt-[2px] h-[12px] w-[12px] shrink-0" /> : <TriangleAlert className="mt-[2px] h-[12px] w-[12px] shrink-0" />}
          <span className={a.tono === 'bien' ? '' : 'text-[var(--ls-t2)]'}>{a.texto}</span>
        </motion.li>
      ))}
    </ul>
  )
}

function BarraDeBloque({ b, i }: { b: BloqueDePuntuacion; i: number }) {
  const parte = b.maximo > 0 ? b.puntos / b.maximo : 0
  const color = !b.medible ? 'var(--ls-t4)' : parte >= 0.95 ? COLOR_ESTADO.verde : parte >= 0.6 ? COLOR_ESTADO.ambar : COLOR_ESTADO.rojo
  return (
    <div title={b.siguiente ?? 'Al máximo'}>
      <div className="mb-[3px] flex items-center justify-between text-[11.5px]">
        <span className="text-[var(--ls-t2)]">{b.nombre}</span>
        <span className="tabular-nums text-[var(--ls-t3)]">{b.medible ? `${Math.round(b.puntos)} / ${b.maximo}` : 'sin datos'}</span>
      </div>
      <div className="h-[5px] overflow-hidden rounded-full bg-[var(--ls-sup3)]">
        <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${(b.medible ? parte : 0) * 100}%`, background: color }} transition={{ type: 'spring', stiffness: 170, damping: 24, delay: i * 0.03 }} />
      </div>
    </div>
  )
}


function Campo({ etiqueta, medida, cambiado, ayuda, children }: { etiqueta: string; medida: ReturnType<typeof medidasDeEdicion>[number]; cambiado: boolean; ayuda?: string; children: React.ReactNode }) {
  const pct = Math.min(1, medida.valor / medida.limite)
  const color = medida.pasa ? COLOR_ESTADO.rojo : pct > 0.92 ? COLOR_ESTADO.ambar : ACENTO.seo
  return (
    <div className="flex flex-col gap-[6px]">
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-semibold text-[var(--ls-t1)]">{etiqueta}</span>
        {cambiado && <Insignia tono="azul" tamano="sm">cambiado</Insignia>}
        <span className="ml-auto flex items-center gap-2">
          <span className="h-[5px] w-[64px] overflow-hidden rounded-full bg-[var(--ls-sup2)]">
            <motion.span className="block h-full rounded-full" animate={{ width: `${Math.max(medida.valor > 0 ? 3 : 0, pct * 100)}%` }} transition={{ duration: 0.2 }} style={{ background: color }} />
          </span>
          <span className="text-[12px] tabular-nums" style={{ color: medida.pasa ? COLOR_ESTADO.rojo : 'var(--ls-t3)' }}>
            {medida.valor.toLocaleString('es-ES')} / {medida.limite.toLocaleString('es-ES')} {medida.unidad}
          </span>
        </span>
      </div>
      {children}
      {ayuda && <p className="text-[12px] leading-[1.4] text-[var(--ls-t4)]">{ayuda}</p>}
    </div>
  )
}

/** Lo que había y lo nuevo de un campo: palabras nuevas en verde, las que salen tachadas */
function Diferencia({ campo, antes, despues }: { campo: CampoFicha; antes: TextosFicha; despues: TextosFicha }) {
  const valor = (x: TextosFicha) => (campo === 'bullets' ? x.bullets.map(normalizarTexto).filter(Boolean).join('\n') : normalizarTexto((x[campo] as string | null | undefined) ?? ''))
  const a = valor(antes)
  const d = valor(despues)
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ls-t4)]">{NOMBRE_DE_CAMPO[campo]}</span>
      <p className="whitespace-pre-line text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
        {a ? trozosNuevos(d, a).map((x, i) => (x.nuevo ? <del key={i} style={{ color: COLOR_ESTADO.rojo, textDecorationThickness: '1.5px' }}>{x.texto}</del> : <span key={i}>{x.texto}</span>)) : <span className="italic text-[var(--ls-t4)]">vacío</span>}
      </p>
      <p className="whitespace-pre-line rounded-[8px] px-2 py-1 text-[12.5px] leading-[1.5] text-[var(--ls-t1)]" style={{ background: mezcla(ACENTO.seo, 7) }}>
        {d ? trozosNuevos(a, d).map((x, i) => (x.nuevo ? <mark key={i} className="rounded-[3px] px-[1px] text-[var(--ls-t1)]" style={{ background: mezcla(COLOR_ESTADO.verde, 24) }}>{x.texto}</mark> : <span key={i}>{x.texto}</span>)) : <span className="italic text-[var(--ls-t4)]">vacío</span>}
      </p>
    </div>
  )
}

/** Las ediciones que llegaron a la ficha: se pueden desplegar para ver qué cambiaron y volver a lo de antes */
const VUELVE: ReadonlySet<EdicionGuardada['estado']> = new Set(['aplicada', 'enviada', 'parcial'])

/** Una edición desplegable: lo que cambió y «Cargar esta versión en el editor» (lo de antes de esa edición, por el flujo normal: validar, confirmar y aplicar) */
function VersionDesplegable({ e, texto, onCargar }: { e: EdicionGuardada; texto?: string; onCargar?: (e: EdicionGuardada) => void }) {
  const [ver, setVer] = useState(false)
  const antes = paraEditor(e.antes ?? {})
  const despues = paraEditor(e.despues ?? {})
  return (
    <div className="flex flex-col gap-1">
      {texto && <span>{texto}</span>}
      <button type="button" onClick={() => setVer((v) => !v)} aria-expanded={ver} className="flex w-fit items-center gap-1 text-[12px] font-medium text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
        <ChevronDown className="h-[13px] w-[13px] transition-transform" style={{ transform: ver ? 'rotate(180deg)' : undefined }} /> {ver ? 'Ocultar el cambio' : 'Ver qué cambió'}
      </button>
      <AnimatePresence initial={false}>
        {ver && (
          <motion.div key="v" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="mt-1 flex flex-col gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3">
              {e.campos.map((c) => (
                <Diferencia key={c} campo={c} antes={antes} despues={despues} />
              ))}
              {onCargar && (
                <div className="flex flex-wrap items-center gap-2">
                  <Boton variante="secundario" tamano="sm" icono={RotateCcw} onClick={() => onCargar(e)}>
                    Cargar esta versión en el editor
                  </Boton>
                  <span className="text-[11.5px] text-[var(--ls-t4)]">Pone lo de antes de este cambio. No se manda nada hasta que valides y apliques.</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** El registro: cada validación y cada envío, quién, cuándo, qué dijo Amazon y si ha quedado */
function Historial({ ediciones, cargando, sinMigracion, onCargar }: { ediciones: EdicionGuardada[]; cargando: boolean; sinMigracion: boolean; onCargar?: (e: EdicionGuardada) => void }) {
  if (sinMigracion) return <p className="mt-3 text-[12.5px]" style={{ color: COLOR_ESTADO.ambar }}>El registro de ediciones llega al lanzar la migración 312 en Supabase.</p>
  if (cargando || ediciones.length === 0) return null
  const hitos: Hito[] = ediciones.map((e) => {
    const est = ESTADO[e.estado]
    const camposTxt = e.campos.map((c) => NOMBRE_DE_CAMPO[c].toLowerCase()).join(', ')
    const quien = e.enviadoPor ?? e.creadoPor ?? undefined
    return {
      id: e.id,
      cuando: e.verificadaAt ?? e.enviadaAt ?? e.createdAt,
      tono: est.tono,
      icono: e.estado === 'aplicada' ? CircleCheck : e.estado === 'enviada' ? Clock : e.origen === 'ia' ? Sparkles : e.estado === 'validada' ? ShieldCheck : CircleAlert,
      autor: quien,
      titulo: (
        <span className="flex flex-wrap items-center gap-2">
          {est.texto}
          <span className="font-normal text-[var(--ls-t3)]">· {camposTxt || 'sin campos'}</span>
          {e.origen === 'ia' && <Insignia tono="violeta" tamano="sm">IA</Insignia>}
          {e.fueraDeVentana && <Insignia tono="ambar" tamano="sm">fuera de la ventana del SOP</Insignia>}
        </span>
      ),
      descripcion: (() => {
        const texto = e.verificacion?.explicacion ?? e.error ?? (e.avisos.length > 0 ? e.avisos.join(' ') : undefined)
        return VUELVE.has(e.estado) && e.campos.length > 0 && e.antes ? <VersionDesplegable e={e} texto={texto ?? undefined} onCargar={onCargar} /> : texto
      })(),
    }
  })
  return (
    <div className="mt-4 border-t border-[var(--ls-linea)] pt-3">
      <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-[var(--ls-t1)]">
        <History className="h-[14px] w-[14px] text-[var(--ls-t3)]" /> Registro de cambios
      </div>
      <LineaDeTiempo eventos={hitos} maximo={8} />
    </div>
  )
}

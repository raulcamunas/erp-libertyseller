'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type Modifier } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ArrowLeft,
  AtSign,
  BarChart3,
  Boxes,
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Heading1,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Mail,
  Megaphone,
  MessageSquareText,
  Newspaper,
  Package,
  PenLine,
  PiggyBank,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Star,
  StickyNote,
  Swords,
  Target,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Boton, Insignia, Segmentado } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { correoDelInforme } from '@/lib/informes-cliente/correo'
import { aplicarEdiciones, conAccionesDeMarketing, entero, ordenDeSecciones, periodoEnTexto, SECCIONES, seccionAplica, TITULO, type Ediciones, type InformeCliente, type Seccion, type TextosDelCorreo, type TrabajoExtra } from '@/lib/informes-cliente/tipos'
import type { InformeCompleto } from '@/lib/informes-cliente/servidor'
import { InformeClienteDoc } from './InformeClienteDoc'
import { PaginaDeAcciones } from './AccionesUnaAUna'
import { TareasDelInforme } from './TareasDelInforme'
import { ESTADO_CITA, haceRato, imprimirInforme, pedir, TONO_TIPO } from './comun'

/**
 * EL EDITOR DE UN INFORME AL CLIENTE (/dashboard/informes-clientes/<id>).
 *
 * A la izquierda lo que el gestor cambia: el informe (titular, «Cómo ha ido», qué secciones salen, los textos del trabajo, lo hecho fuera del ERP y su
 * nota) y el correo (para, asunto, saludo, texto y firma). A la derecha, en vivo, el informe o el correo tal como los recibirá el cliente. Las cifras no se
 * editan: salen de Amazon y del registro de trabajo («Recalcular» las vuelve a sacar sin perder lo editado). Todo se guarda solo, al dejar de escribir.
 */

type Respuesta = { informe: InformeCompleto; correo: TextosDelCorreo; url: string; esAdmin: boolean }
/** Un campo de una línea: sin caja hasta que se pasa por encima o se escribe (el panel respira y cabe el doble) */
const CAMPO =
  'w-full min-w-0 rounded-[8px] border border-transparent bg-transparent px-2 text-[13px] text-[var(--ls-t1)] outline-none transition-colors hover:bg-[var(--ls-sup2)] focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))] focus:bg-[var(--ls-fondo)] disabled:opacity-60'
/** Los bloques que se abren solos la primera vez; lo que abra o cierre cada uno se recuerda en este navegador */
const ABIERTAS_POR_DEFECTO: Record<string, boolean> = { titular: true, puntos: true, secciones: false, trabajo: false, nota: false, 'correo-datos': true, 'correo-texto': true }
const CLAVE_ABIERTAS = 'informes-clientes:editor:abiertas'
/** Arrastrar solo arriba y abajo */
const soloVertical: Modifier = ({ transform }) => ({ ...transform, x: 0 })
/** El icono y el color de cada sección en el editor */
const ASPECTO: Record<Seccion, { icono: LucideIcon; color: string }> = {
  serie: { icono: BarChart3, color: '#F26212' },
  productos: { icono: Package, color: '#F59E0B' },
  trabajo: { icono: Wrench, color: '#3B82F6' },
  seo: { icono: FileText, color: '#8B5CF6' },
  acciones: { icono: ListChecks, color: '#06B6D4' },
  publicidad: { icono: Megaphone, color: '#EC4899' },
  mercado: { icono: Target, color: '#22C55E' },
  resenas: { icono: Star, color: '#EAB308' },
  competencia: { icono: Swords, color: '#EF4444' },
  buybox: { icono: Trophy, color: '#14B8A6' },
  stock: { icono: Boxes, color: '#A855F7' },
  rentabilidad: { icono: PiggyBank, color: '#10B981' },
}

export function EditorInformeCliente({ id }: { id: string }) {
  const router = useRouter()
  const [r, setR] = useState<Respuesta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ediciones, setEdiciones] = useState<Ediciones>({})
  const [correo, setCorreo] = useState<TextosDelCorreo>({ para: '', asunto: '', saludo: '', intro: '', firma: '' })
  const [panel, setPanel] = useState<'informe' | 'correo'>('informe')
  // «Acciones»: la pestaña «Acciones de marketing desglosadas» que ve el cliente (InformeConPestanas)
  const [vista, setVista] = useState<'informe' | 'correo' | 'acciones'>('informe')
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [borrar, setBorrar] = useState(false)
  // Guardado solo: cada cambio sube `editado`; al guardar, `guardado` lo alcanza. Distintos = hay algo sin guardar
  const [editado, setEditado] = useState(0)
  const [guardado, setGuardado] = useState(0)
  const [guardadoAt, setGuardadoAt] = useState<string | null>(null)
  const ultimo = useRef({ ediciones, correo })
  ultimo.current = { ediciones, correo }
  // Qué bloques del panel están abiertos (se recuerda en el navegador)
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>(ABIERTAS_POR_DEFECTO)
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_ABIERTAS) ?? 'null') as Record<string, boolean> | null
      if (g && typeof g === 'object') setAbiertas((a) => ({ ...a, ...g }))
    } catch {
      /* sin preferencias guardadas */
    }
  }, [])
  const abierta = (k: string) => abiertas[k] ?? false
  const alternar = (k: string) =>
    setAbiertas((a) => {
      const n = { ...a, [k]: !(a[k] ?? false) }
      try {
        localStorage.setItem(CLAVE_ABIERTAS, JSON.stringify(n))
      } catch {
        /* navegador sin almacenamiento */
      }
      return n
    })
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  // Claves estables de los puntos de «Cómo ha ido» (para arrastrarlos sin que la caja que se escribe salte a otro punto)
  const clavesRef = useRef<string[]>([])
  const sigClave = useRef(0)

  // El router en una referencia: si `cargar` dependiera de él, cualquier cambio suyo volvería a leer el informe y pisaría lo que se está editando
  const routerRef = useRef(router)
  routerRef.current = router
  const cargar = useCallback(async () => {
    try {
      const x = await pedir<Respuesta>(`/api/informes-clientes?id=${id}`)
      if (x.informe.version !== 2) {
        routerRef.current.replace(`/dashboard/cuentas/informe/${id}`)
        return
      }
      setR(x)
      setEdiciones(x.informe.ediciones ?? {})
      setCorreo(x.correo)
      setGuardadoAt(x.informe.actualizadoAt)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [id])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const guardarYa = useCallback(async () => {
    const v = editado
    await pedir('/api/informes-clientes', { method: 'POST', body: JSON.stringify({ accion: 'guardar', id, ...ultimo.current }) })
    setGuardado((g) => Math.max(g, v))
    setGuardadoAt(new Date().toISOString())
  }, [editado, id])

  useEffect(() => {
    if (editado === 0 || editado === guardado) return
    const t = setTimeout(() => {
      guardarYa().catch((e) => toast.error(e instanceof Error ? e.message : 'No se ha podido guardar'))
    }, 900)
    return () => clearTimeout(t)
  }, [editado, guardado, guardarYa])

  useEffect(() => {
    const aviso = (e: BeforeUnloadEvent) => {
      if (editado !== guardado) e.preventDefault()
    }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [editado, guardado])

  // OJO: `f` se ejecuta más tarde (al pintar). El texto de un campo se lee ANTES (const v = e.target.value): dentro de `f` el campo ya ha vuelto a su valor
  const editar = (f: (e: Ediciones) => Ediciones) => {
    setEdiciones((e) => f(e))
    setEditado((n) => n + 1)
  }
  const editarCorreo = (c: Partial<TextosDelCorreo>) => {
    setCorreo((x) => ({ ...x, ...c }))
    setEditado((n) => n + 1)
  }

  const original = r?.informe.datos as InformeCliente | undefined
  const d = useMemo(() => (original ? aplicarEdiciones(original, ediciones) : null), [original, ediciones])
  const htmlCorreo = useMemo(() => (d && r ? correoDelInforme(d, r.url, correo).html : ''), [d, r, correo])

  const accion = async (nombre: string, cuerpo: Record<string, unknown>, ok: string) => {
    setOcupado(nombre)
    try {
      if (editado !== guardado) await guardarYa()
      await pedir('/api/informes-clientes', { method: 'POST', body: JSON.stringify({ id, ...cuerpo }) })
      toast.success(ok)
      await cargar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido completar')
    } finally {
      setOcupado(null)
    }
  }

  if (error)
    return (
      <div className="mx-auto max-w-[700px] py-16 text-center">
        <p className="text-[14px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>
        <Link href="/dashboard/informes-clientes" className="mt-3 inline-block text-[13px] text-[#FF8A3D] hover:underline">
          Volver a Informes Clientes
        </Link>
      </div>
    )
  if (!r || !d || !original)
    return (
      <div className="flex items-center gap-2 py-20 text-[13px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin" /> Abriendo el informe…
      </div>
    )

  const inf = r.informe
  const publicado = inf.estado === 'publicado'
  // Solo los módulos que lleva (los del cliente en Configuración, ya filtrados por tipo al generarlo); en los informes de antes, los de su enfoque
  const enfoque = original.enfoque ?? 'marca_propia'
  const disponibles = SECCIONES.filter((s) => (original.modulos ? original.modulos.includes(s.id) : seccionAplica(s.id, inf.tipo, enfoque) && s.porDefecto.includes(enfoque)))
  // En el orden en que salen en el informe (el del gestor si las ha arrastrado)
  const secciones = ordenDeSecciones(enfoque, ediciones.orden).flatMap((id) => disponibles.filter((s) => s.id === id))
  const ocultas = new Set(ediciones.ocultas ?? [])
  const puntos = ediciones.puntos ?? original.lectura.puntos
  const ponerPuntos = (p: string[]) => editar((e) => ({ ...e, puntos: p }))
  if (clavesRef.current.length !== puntos.length) clavesRef.current = puntos.map(() => `p${sigClave.current++}`)
  const clavesPuntos = clavesRef.current
  const alSoltarPunto = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const a = clavesPuntos.indexOf(String(active.id))
    const b = clavesPuntos.indexOf(String(over.id))
    if (a < 0 || b < 0) return
    clavesRef.current = arrayMove(clavesPuntos, a, b)
    ponerPuntos(arrayMove(puntos, a, b))
  }
  const quitarPunto = (i: number) => {
    clavesRef.current = clavesPuntos.filter((_, k) => k !== i)
    ponerPuntos(puntos.filter((_, k) => k !== i))
  }
  const anadirPunto = () => {
    clavesRef.current = [...clavesPuntos, `p${sigClave.current++}`]
    ponerPuntos([...puntos, ''])
    if (!abierta('puntos')) alternar('puntos')
  }
  const alSoltarSeccion = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = secciones.map((s) => s.id)
    const a = ids.indexOf(active.id as Seccion)
    const b = ids.indexOf(over.id as Seccion)
    if (a < 0 || b < 0) return
    // Se guarda el orden entero (también las secciones de este enfoque que este informe no lleva, en su sitio de siempre detrás)
    const nuevo = arrayMove(ids, a, b)
    editar((e) => ({ ...e, orden: ordenDeSecciones(enfoque, nuevo) }))
  }
  const extra = ediciones.extra ?? []
  const ponerExtra = (x: TrabajoExtra[]) => editar((e) => ({ ...e, extra: x }))
  const sinGuardar = editado !== guardado

  return (
    <div className="mx-auto w-full max-w-[1600px]">
      {/* La barra de arriba: de quién es, en qué estado está y lo que se puede hacer */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-fondo)_88%,transparent)] px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/informes-clientes" aria-label="Volver a Informes Clientes" className="flex h-9 w-9 items-center justify-center rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[17px] font-semibold text-[var(--ls-t1)]">{inf.cliente}</h1>
              <Insignia tono={TONO_TIPO[inf.tipo]}>{TITULO[inf.tipo]}</Insignia>
              <Insignia tono={ESTADO_CITA[inf.estado].tono}>{ESTADO_CITA[inf.estado].texto}</Insignia>
            </div>
            <div className="text-[12px] text-[var(--ls-t3)]">
              {periodoEnTexto(inf.desde, inf.hasta)} · {sinGuardar ? 'guardando…' : guardadoAt ? `guardado ${haceRato(guardadoAt)}` : 'sin cambios'}
              {inf.enviadoA ? ` · correo enviado a ${inf.enviadoA}` : ''}
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!publicado && (
              <Boton tamano="sm" variante="fantasma" icono={RefreshCw} cargando={ocupado === 'recalcular'} onClick={() => void accion('recalcular', { accion: 'recalcular' }, 'Cifras al día')} title="Vuelve a sacar las cifras de Amazon y del registro de trabajo; lo editado se conserva">
                Recalcular
              </Boton>
            )}
            <Boton
              tamano="sm"
              icono={Download}
              onClick={() => {
                setVista('informe')
                setTimeout(() => !imprimirInforme('informe-vista', `${inf.cliente} · ${TITULO[inf.tipo]} ${periodoEnTexto(inf.desde, inf.hasta)}`) && toast.error('El navegador ha bloqueado la ventana del PDF: permite las ventanas emergentes de esta página.'), 60)
              }}
            >
              PDF
            </Boton>
            {publicado && (
              <Boton tamano="sm" icono={Link2} onClick={() => navigator.clipboard?.writeText(r.url).then(() => toast.success('Enlace copiado: es el que abre el cliente sin entrar al ERP'), () => toast.error('No se ha podido copiar'))}>
                Enlace
              </Boton>
            )}
            <Boton tamano="sm" icono={Mail} onClick={() => (setPanel('correo'), setVista('correo'))}>
              Correo
            </Boton>
            {publicado ? (
              <Boton tamano="sm" variante="secundario" icono={Undo2} cargando={ocupado === 'despublicar'} onClick={() => void accion('despublicar', { accion: 'despublicar' }, 'El cliente ya no lo ve')}>
                Despublicar
              </Boton>
            ) : (
              <Boton tamano="sm" variante="primario" icono={Upload} cargando={ocupado === 'publicar'} onClick={() => void accion('publicar', { accion: 'publicar' }, 'Publicado: el cliente ya lo ve en «Mis informes» y en su enlace')}>
                Publicar
              </Boton>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(360px,440px)_1fr]">
        {/* ---------------- Lo que se edita ---------------- */}
        <aside className="flex flex-col gap-2.5 [&>*]:shrink-0 lg:sticky lg:top-[86px] lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto lg:pr-1">
          {/* Qué se edita: el informe o el correo, con su color */}
          <div className="grid grid-cols-2 gap-1 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-1">
            {(
              [
                { id: 'informe', texto: 'Informe', icono: Newspaper, color: '#F26212' },
                { id: 'correo', texto: 'Correo', icono: Mail, color: '#06B6D4' },
              ] as const
            ).map((o) => {
              const activo = panel === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => (setPanel(o.id), setVista(o.id))}
                  className="flex h-9 items-center justify-center gap-2 rounded-[10px] text-[13px] font-semibold transition-all"
                  style={activo ? { background: `color-mix(in srgb, ${o.color} 18%, var(--ls-sup))`, color: o.color, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${o.color} 40%, transparent)` } : { color: 'var(--ls-t3)' }}
                >
                  <o.icono className="h-[15px] w-[15px]" /> {o.texto}
                </button>
              )
            })}
          </div>

          {panel === 'informe' ? (
            <>
              <Tarjeta
                id="titular"
                icono={Heading1}
                color="#F26212"
                titulo="Titular"
                resumen={ediciones.titular ? 'editado' : 'el del sistema'}
                abierta={abierta('titular')}
                alternar={() => alternar('titular')}
                deshacer={ediciones.titular ? () => editar((e) => ({ ...e, titular: null })) : undefined}
              >
                <TextoVivo
                  value={ediciones.titular ?? original.lectura.titular}
                  onChange={(v) => editar((x) => ({ ...x, titular: v }))}
                  className="text-[14px] font-semibold"
                />
              </Tarjeta>

              <Tarjeta
                id="puntos"
                icono={MessageSquareText}
                color="#F59E0B"
                titulo="Cómo ha ido"
                resumen={`${puntos.length} ${puntos.length === 1 ? 'punto' : 'puntos'}`}
                abierta={abierta('puntos')}
                alternar={() => alternar('puntos')}
                deshacer={ediciones.puntos ? () => editar((e) => ({ ...e, puntos: null })) : undefined}
                ayuda="Arrastra por el asa para cambiar el orden. Cada punto es una línea de la primera página."
              >
                <DndContext sensors={sensores} collisionDetection={closestCenter} modifiers={[soloVertical]} onDragEnd={alSoltarPunto}>
                  <SortableContext items={clavesPuntos} strategy={verticalListSortingStrategy}>
                    <div className="flex flex-col gap-1">
                      {puntos.map((p, i) => (
                        <PuntoOrdenable
                          key={clavesPuntos[i]}
                          id={clavesPuntos[i]}
                          n={i + 1}
                          texto={p}
                          onTexto={(v) => ponerPuntos(puntos.map((x, k) => (k === i ? v : x)))}
                          onQuitar={() => quitarPunto(i)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
                <button type="button" onClick={anadirPunto} className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[color-mix(in_srgb,#F59E0B_45%,var(--ls-linea))] text-[12.5px] font-medium text-[#F59E0B] transition-colors hover:bg-[color-mix(in_srgb,#F59E0B_10%,transparent)]">
                  <Plus className="h-[14px] w-[14px]" /> Añadir un punto
                </button>
              </Tarjeta>

              <Tarjeta
                id="secciones"
                icono={Layers}
                color="#8B5CF6"
                titulo="Secciones"
                resumen={`${secciones.filter((s) => !ocultas.has(s.id)).length} de ${secciones.length}`}
                abierta={abierta('secciones')}
                alternar={() => alternar('secciones')}
                deshacer={ediciones.orden ? () => editar((e) => ({ ...e, orden: null })) : undefined}
                textoDeshacer="Orden de siempre"
                ayuda="Arrástralas para cambiar el orden del informe; apaga las que no quieras enseñar este periodo. La primera página y el cierre van siempre."
              >
                <DndContext sensors={sensores} collisionDetection={closestCenter} modifiers={[soloVertical]} onDragEnd={alSoltarSeccion}>
                  <SortableContext items={secciones.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                    <div className="flex flex-col gap-1">
                      {secciones.map((s) => (
                        <SeccionOrdenable
                          key={s.id}
                          id={s.id}
                          nombre={s.nombre}
                          explica={s.explica}
                          visible={!ocultas.has(s.id)}
                          onAlternar={() => {
                            const ve = !ocultas.has(s.id)
                            editar((e) => ({ ...e, ocultas: ve ? [...(e.ocultas ?? []), s.id] : (e.ocultas ?? []).filter((x): x is Seccion => x !== s.id) }))
                          }}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              </Tarjeta>

              {!ocultas.has('trabajo') && (
                <Tarjeta
                  id="trabajo"
                  icono={Wrench}
                  color="#3B82F6"
                  titulo="El trabajo del periodo"
                  resumen={`${original.trabajo.hecho.filter((h) => !ediciones.trabajo?.[h.clave]?.oculto).length} tarjetas${extra.length ? ` · ${extra.length} añadidas` : ''}`}
                  abierta={abierta('trabajo')}
                  alternar={() => alternar('trabajo')}
                  ayuda="Los textos de cada tarjeta. Las cantidades salen del registro de cambios y no se tocan."
                >
                  <div className="flex flex-col gap-2">
                    {original.trabajo.hecho.map((h) => {
                      const c = ediciones.trabajo?.[h.clave] ?? {}
                      const poner = (cambio: Record<string, unknown>) => editar((e) => ({ ...e, trabajo: { ...(e.trabajo ?? {}), [h.clave]: { ...(e.trabajo?.[h.clave] ?? {}), ...cambio } } }))
                      return (
                        <div key={h.clave} className={`rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)] transition-opacity ${c.oculto ? 'opacity-50' : ''}`}>
                          <div className="flex items-center gap-2 px-2 py-1.5">
                            <span className="flex h-7 min-w-[36px] items-center justify-center rounded-[8px] px-1.5 text-[13px] font-bold tabular-nums" style={{ background: 'color-mix(in srgb, #3B82F6 16%, transparent)', color: '#60A5FA' }}>
                              {entero(h.cantidad)}
                            </span>
                            <input value={c.titulo ?? h.titulo} onChange={(e) => poner({ titulo: e.target.value })} className={`${CAMPO} h-8 font-semibold`} disabled={c.oculto} aria-label="Título de la tarjeta" />
                            <IconoBoton etiqueta={c.oculto ? 'Enseñar en el informe' : 'Quitar del informe'} icono={c.oculto ? EyeOff : Eye} onClick={() => poner({ oculto: !c.oculto })} />
                          </div>
                          {!c.oculto && (
                            <div className="flex flex-col gap-1 px-2 pb-2">
                              <TextoVivo value={c.porque ?? h.porque} onChange={(v) => poner({ porque: v })} placeholder="Por qué" className="text-[12.5px] text-[var(--ls-t2)]" />
                              <div className="rounded-[8px] border-l-[3px] border-[#F26212] bg-[color-mix(in_srgb,#F26212_8%,transparent)]">
                                <TextoVivo value={c.resultado === undefined ? (h.resultado ?? '') : (c.resultado ?? '')} onChange={(v) => poner({ resultado: v })} placeholder="Resultado (opcional): sale en naranja debajo" className="text-[12.5px]" />
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {original.trabajo.hecho.length === 0 && <p className="text-[12.5px] text-[var(--ls-t3)]">El registro no tiene cambios en este periodo.</p>}

                    <div className="mt-1 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ls-t4)]">
                      <span className="h-px flex-1 bg-[var(--ls-linea)]" /> Lo hecho fuera del ERP <span className="h-px flex-1 bg-[var(--ls-linea)]" />
                    </div>
                    {extra.map((l, i) => (
                      <div key={i} className="rounded-[12px] border border-dashed border-[color-mix(in_srgb,#3B82F6_40%,var(--ls-linea))] px-2 py-1.5">
                        <div className="flex items-center gap-2">
                          <input type="number" min={0} value={l.cantidad} onChange={(e) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, cantidad: Number(e.target.value) || 0 } : x)))} className={`${CAMPO} h-8 w-[58px] text-center font-bold tabular-nums text-[#60A5FA]`} aria-label="Cantidad" />
                          <input value={l.titulo} onChange={(e) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, titulo: e.target.value } : x)))} className={`${CAMPO} h-8 font-semibold`} placeholder="Qué (p. ej. «Imágenes renovadas»)" />
                          <IconoBoton etiqueta="Quitar" icono={Trash2} onClick={() => ponerExtra(extra.filter((_, k) => k !== i))} />
                        </div>
                        <TextoVivo value={l.porque} onChange={(v) => ponerExtra(extra.map((x, k) => (k === i ? { ...x, porque: v } : x)))} placeholder="Por qué" className="text-[12.5px] text-[var(--ls-t2)]" />
                      </div>
                    ))}
                    <button type="button" onClick={() => ponerExtra([...extra, { titulo: '', cantidad: 1, porque: '' }])} className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[color-mix(in_srgb,#3B82F6_45%,var(--ls-linea))] text-[12.5px] font-medium text-[#60A5FA] transition-colors hover:bg-[color-mix(in_srgb,#3B82F6_10%,transparent)]">
                      <Plus className="h-[14px] w-[14px]" /> Añadir trabajo hecho fuera del ERP
                    </button>

                    <TareasDelInforme informeId={inf.id} tareas={ediciones.tareas ?? []} cambiar={(t) => editar((e) => ({ ...e, tareas: t }))} />
                  </div>
                </Tarjeta>
              )}

              <Tarjeta
                id="nota"
                icono={StickyNote}
                color="#EC4899"
                titulo="Nota para el cliente"
                resumen={ediciones.nota?.texto ? 'con nota' : 'opcional'}
                abierta={abierta('nota')}
                alternar={() => alternar('nota')}
                ayuda="Sale antes del cierre del informe y en el correo."
              >
                <input
                  value={ediciones.nota?.titulo ?? 'Nota de tu gestor'}
                  onChange={(e) => {
                    const v = e.target.value
                    editar((x) => ({ ...x, nota: { titulo: v, texto: x.nota?.texto ?? '' } }))
                  }}
                  className={`${CAMPO} mb-1 h-8 font-semibold`}
                  aria-label="Título de la nota"
                />
                <TextoVivo
                  value={ediciones.nota?.texto ?? ''}
                  onChange={(v) => editar((x) => ({ ...x, nota: { titulo: x.nota?.titulo ?? 'Nota de tu gestor', texto: v } }))}
                  placeholder="Un comentario tuyo sobre el periodo"
                  minimo={3}
                />
              </Tarjeta>

              {!publicado && (
                <div className="flex items-center gap-2 px-1 pb-2">
                  {borrar ? (
                    <>
                      <span className="text-[12.5px] text-[var(--ls-t2)]">¿Borrar este borrador?</span>
                      <Boton
                        tamano="sm"
                        variante="peligro"
                        icono={Trash2}
                        onClick={async () => {
                          try {
                            await pedir(`/api/informes-clientes?id=${id}`, { method: 'DELETE' })
                            toast.success('Borrador borrado')
                            router.push('/dashboard/informes-clientes')
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : 'No se ha podido borrar')
                          }
                        }}
                      >
                        Sí, borrar
                      </Boton>
                      <Boton tamano="sm" variante="fantasma" onClick={() => setBorrar(false)}>
                        No
                      </Boton>
                    </>
                  ) : (
                    <button type="button" onClick={() => setBorrar(true)} className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ls-t4)] transition-colors hover:text-[#EF4444]">
                      <Trash2 className="h-[13px] w-[13px]" /> Borrar borrador
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <Tarjeta id="correo-datos" icono={AtSign} color="#06B6D4" titulo="Para y asunto" resumen={correo.para ? correo.para.split(',')[0].trim() : 'sin destinatario'} abierta={abierta('correo-datos')} alternar={() => alternar('correo-datos')}>
                <Etiqueta texto="Para" ayuda="Una o varias, separadas por comas (máximo cinco). Se recuerda para la próxima vez." />
                <input value={correo.para} onChange={(e) => editarCorreo({ para: e.target.value })} className={`${CAMPO} mb-2 h-9`} placeholder="cliente@empresa.com" inputMode="email" />
                <Etiqueta texto="Asunto" />
                <input value={correo.asunto} onChange={(e) => editarCorreo({ asunto: e.target.value })} className={`${CAMPO} h-9`} />
              </Tarjeta>
              <Tarjeta id="correo-texto" icono={PenLine} color="#14B8A6" titulo="Saludo, texto y firma" resumen={correo.saludo || 'sin saludo'} abierta={abierta('correo-texto')} alternar={() => alternar('correo-texto')}>
                <Etiqueta texto="Saludo" />
                <input value={correo.saludo} onChange={(e) => editarCorreo({ saludo: e.target.value })} className={`${CAMPO} mb-2 h-9`} />
                <Etiqueta texto="Texto" />
                <div className="mb-2 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)]">
                  <TextoVivo value={correo.intro} onChange={(v) => editarCorreo({ intro: v })} minimo={3} />
                </div>
                <Etiqueta texto="Firma" />
                <div className="rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)]">
                  <TextoVivo value={correo.firma} onChange={(v) => editarCorreo({ firma: v })} minimo={3} />
                </div>
              </Tarjeta>
              <div className="overflow-hidden rounded-[16px] border border-[color-mix(in_srgb,#F26212_35%,var(--ls-linea))] bg-[linear-gradient(135deg,color-mix(in_srgb,#F26212_14%,var(--ls-sup))_0%,var(--ls-sup)_70%)] p-4">
                <p className="mb-3 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">
                  {inf.tipo === 'semanal'
                    ? 'Sale con el resumen de la semana y el enlace al detalle.'
                    : 'Sale con «Cómo ha ido» entero, el producto estrella, el trabajo y las fichas trabajadas, y el botón al informe completo.'}{' '}
                  Al enviarlo, el informe queda publicado.
                </p>
                <Boton variante="primario" icono={Send} className="w-full" cargando={ocupado === 'enviar'} disabled={!correo.para.trim() || !correo.asunto.trim()} onClick={() => void accion('enviar', { accion: 'enviar', correo }, 'Correo enviado y publicado')}>
                  {inf.enviadoAt ? 'Enviar otra vez' : 'Enviar el correo'}
                </Boton>
                {inf.enviadoAt && (
                  <p className="mt-2 flex items-center gap-1 text-[12px] text-[var(--ls-t3)]">
                    <Check className="h-[13px] w-[13px]" style={{ color: COLOR_ESTADO.verde }} /> Enviado {haceRato(inf.enviadoAt)} a {inf.enviadoA}
                  </p>
                )}
              </div>
            </>
          )}
        </aside>

        {/* ---------------- Cómo lo verá el cliente ---------------- */}
        <section className="min-w-0">
          <div className="mb-3 flex items-center gap-2">
            <Segmentado
              etiqueta="Vista previa"
              tamano="sm"
              valor={vista}
              onCambio={setVista}
              opciones={[
                { id: 'informe', texto: 'Informe', icono: Eye },
                ...(conAccionesDeMarketing(d) ? [{ id: 'acciones' as const, texto: 'Acciones de marketing', icono: ListChecks }] : []),
                { id: 'correo', texto: 'Correo', icono: Mail },
              ]}
            />
            <span className="text-[12px] text-[var(--ls-t4)]">Así lo verá el cliente</span>
          </div>
          {!(d.negocio.actual.ventas > 0) && (
            <p className="mb-3 rounded-[12px] border border-[#F26212]/30 bg-[#FEF3EC] px-3 py-2 text-[12.5px] text-[#8A3A0B]">
              Este informe no tiene ventas del periodo. Revisa que la cuenta de Amazon del cliente esté conectada y con datos antes de publicarlo.
            </p>
          )}
          <div className="rounded-[18px] p-3 sm:p-5" style={{ background: '#E7E2DA' }}>
            <div id="informe-vista-caja" hidden={vista !== 'informe'}>
              <div id="informe-vista">
                <InformeClienteDoc d={d} excelHref={`/api/informes-clientes/acciones?id=${inf.id}`} alVerAcciones={conAccionesDeMarketing(d) ? () => setVista('acciones') : undefined} />
              </div>
            </div>
            {vista === 'acciones' && conAccionesDeMarketing(d) && <PaginaDeAcciones d={d} excelHref={`/api/informes-clientes/acciones?id=${inf.id}`} />}
            {vista === 'correo' && <iframe title="Vista previa del correo" srcDoc={htmlCorreo} className="mx-auto block h-[1100px] w-full max-w-[680px] rounded-[14px] border-0 bg-[#F3F1EE]" />}
          </div>
        </section>
      </div>
    </div>
  )
}

/** Un bloque del panel: icono y color propios, un resumen en la cabecera y se pliega para que el panel quepa en una pantalla */
function Tarjeta({
  icono: Icono,
  color,
  titulo,
  resumen,
  ayuda,
  deshacer,
  textoDeshacer = 'El del sistema',
  abierta,
  alternar,
  children,
}: {
  id: string
  icono: LucideIcon
  color: string
  titulo: string
  resumen?: string
  ayuda?: string
  deshacer?: () => void
  textoDeshacer?: string
  abierta: boolean
  alternar: () => void
  children: React.ReactNode
}) {
  return (
    <div
      className="overflow-hidden rounded-[16px] border bg-[var(--ls-sup)] transition-colors"
      style={{ borderColor: abierta ? `color-mix(in srgb, ${color} 32%, var(--ls-linea))` : 'var(--ls-linea)' }}
    >
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <button type="button" onClick={alternar} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-expanded={abierta}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]" style={{ background: `color-mix(in srgb, ${color} 17%, transparent)`, color }}>
            <Icono className="h-[15px] w-[15px]" />
          </span>
          <span className="truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{titulo}</span>
          {resumen && (
            <span className="shrink-0 rounded-full px-2 py-[1px] text-[11px] font-medium" style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}>
              {resumen}
            </span>
          )}
        </button>
        {deshacer && (
          <button type="button" onClick={deshacer} className="inline-flex shrink-0 items-center gap-1 rounded-[7px] px-1.5 py-1 text-[11px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" title="Vuelve a lo que propone el sistema">
            <RotateCcw className="h-[11px] w-[11px]" /> {textoDeshacer}
          </button>
        )}
        <button type="button" onClick={alternar} aria-label={abierta ? 'Plegar' : 'Desplegar'} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
          <ChevronDown className={`h-[15px] w-[15px] transition-transform ${abierta ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {abierta && (
        <div className="border-t border-[var(--ls-linea)] px-3 pb-3 pt-2.5">
          {ayuda && <p className="mb-2 text-[11.5px] leading-[1.45] text-[var(--ls-t3)]">{ayuda}</p>}
          {children}
        </div>
      )}
    </div>
  )
}

/** Caja de texto que crece con lo que se escribe (sin barra ni asa): se lee entera y no ocupa más de lo que necesita */
function TextoVivo({ value, onChange, placeholder, className = '', minimo = 1 }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; minimo?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const ajustar = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    // scrollHeight no cuenta el borde, y la caja mide con él (border-box): sin sumarlo, la última línea se come 2 px
    const cs = getComputedStyle(el)
    el.style.height = `${el.scrollHeight + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0)}px`
  }, [])
  useEffect(ajustar, [value, ajustar])
  // También cuando cambia el ancho (se abre el bloque, se mueve la ventana) y cuando llega la letra: medida antes, el texto salía cortado
  useEffect(() => {
    const el = ref.current
    if (!el) return
    void document.fonts?.ready.then(ajustar)
    if (typeof ResizeObserver === 'undefined') return
    let ancho = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === ancho) return
      ancho = el.clientWidth
      ajustar()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ajustar])
  return (
    <textarea
      ref={ref}
      rows={minimo}
      value={value}
      placeholder={placeholder}
      // OJO: el texto se lee aquí, antes de `editar` (que corre al pintar)
      onChange={(e) => onChange(e.target.value)}
      className={`block w-full resize-none overflow-hidden rounded-[8px] border border-transparent bg-transparent px-2 py-1.5 text-[13px] leading-[1.5] text-[var(--ls-t1)] outline-none transition-colors placeholder:text-[var(--ls-t4)] hover:bg-[var(--ls-sup2)] focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))] focus:bg-[var(--ls-fondo)] ${className}`}
    />
  )
}

/** Un punto de «Cómo ha ido»: el asa para arrastrarlo, su número, el texto y quitarlo */
function PuntoOrdenable({ id, n, texto, onTexto, onQuitar }: { id: string; n: number; texto: string; onTexto: (v: string) => void; onQuitar: () => void }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id })
  const estilo: CSSProperties = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, position: 'relative' }
  return (
    <div
      ref={setNodeRef}
      style={estilo}
      className={`group flex items-start gap-1 rounded-[10px] border py-0.5 pr-0.5 transition-shadow ${isDragging ? 'border-[color-mix(in_srgb,#F59E0B_55%,transparent)] bg-[var(--ls-sup)] shadow-[0_10px_30px_rgba(0,0,0,0.35)]' : 'border-transparent hover:border-[var(--ls-linea)]'}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label="Arrastrar para cambiar el orden"
        className="mt-[5px] flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-[6px] text-[var(--ls-t4)] transition-colors hover:text-[#F59E0B] active:cursor-grabbing"
      >
        <GripVertical className="h-[14px] w-[14px]" />
      </button>
      <span className="mt-[7px] flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold tabular-nums" style={{ background: 'color-mix(in srgb, #F59E0B 18%, transparent)', color: '#F59E0B' }}>
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <TextoVivo value={texto} onChange={onTexto} placeholder="Escribe el punto…" />
      </div>
      <button type="button" onClick={onQuitar} aria-label="Quitar el punto" title="Quitar el punto" className="mt-[4px] flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t4)] opacity-0 transition-all hover:bg-[color-mix(in_srgb,#EF4444_14%,transparent)] hover:text-[#EF4444] focus:opacity-100 group-hover:opacity-100">
        <X className="h-[14px] w-[14px]" />
      </button>
    </div>
  )
}

/** Una sección del informe: se arrastra para cambiar el orden y se enciende o se apaga */
function SeccionOrdenable({ id, nombre, explica, visible, onAlternar }: { id: Seccion; nombre: string; explica: string; visible: boolean; onAlternar: () => void }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id })
  const { icono: Icono, color } = ASPECTO[id]
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, position: 'relative' }}
      className={`flex items-center gap-2 rounded-[11px] border px-1.5 py-1.5 transition-shadow ${isDragging ? 'bg-[var(--ls-sup)] shadow-[0_10px_30px_rgba(0,0,0,0.35)]' : 'bg-[var(--ls-fondo)]'}`}
      title={explica}
    >
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Arrastrar «${nombre}»`} className="flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-[6px] text-[var(--ls-t4)] transition-colors hover:text-[#8B5CF6] active:cursor-grabbing">
        <GripVertical className="h-[14px] w-[14px]" />
      </button>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] transition-opacity" style={{ background: `color-mix(in srgb, ${color} 17%, transparent)`, color, opacity: visible ? 1 : 0.4 }}>
        <Icono className="h-[13px] w-[13px]" />
      </span>
      <span className={`min-w-0 flex-1 truncate text-[13px] ${visible ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t4)] line-through'}`}>{nombre}</span>
      <button type="button" onClick={onAlternar} aria-label={visible ? `Quitar «${nombre}» del informe` : `Enseñar «${nombre}» en el informe`} className="shrink-0 rounded-full p-0.5">
        <Interruptor on={visible} color={color} />
      </button>
    </div>
  )
}

function Etiqueta({ texto, ayuda }: { texto: string; ayuda?: string }) {
  return (
    <div className="mb-0.5 flex items-baseline gap-2 px-2">
      <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">{texto}</span>
      {ayuda && <span className="truncate text-[11px] text-[var(--ls-t4)]">{ayuda}</span>}
    </div>
  )
}

function IconoBoton({ etiqueta, icono: Icono, onClick, desactivado }: { etiqueta: string; icono: LucideIcon; onClick: () => void; desactivado?: boolean }) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} disabled={desactivado} onClick={onClick} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] disabled:opacity-30">
      <Icono className="h-[14px] w-[14px]" />
    </button>
  )
}

function Interruptor({ on, color = '#F26212' }: { on: boolean; color?: string }) {
  return (
    <span className="relative inline-flex h-[18px] w-[30px] shrink-0 rounded-full transition-colors" style={{ background: on ? color : 'var(--ls-sup2)', boxShadow: 'inset 0 0 0 1px var(--ls-linea)' }} aria-hidden>
      <span className="absolute top-[3px] h-[12px] w-[12px] rounded-full bg-white shadow-sm transition-all" style={{ left: on ? 15 : 3 }} />
    </span>
  )
}

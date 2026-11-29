'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { FolderPlus, GripVertical, LayoutList, RotateCcw, Trash2, CornerUpLeft } from 'lucide-react'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { Boton } from '@/components/ui-ls/Boton'
import { gruposDelMenuPara, type AppConfig } from '@/lib/config/apps'
import { ICONOS_DE_GRUPO, iconoDeGrupo } from '@/lib/layout/iconos-de-grupo'
import {
  borrarGrupoDelEditor,
  claveGrupo,
  contenedorDe,
  estadoDelEditor,
  grupoNuevoEnElEditor,
  menuDeLaPersona,
  menuDelEditor,
  moverEnElEditor,
  PALETA_DEL_MENU,
  type EstadoDelEditor,
  type MenuPersonal,
} from '@/lib/layout/menu-personal'

/**
 * «EDITAR MENÚ»: cada persona ordena su menú ARRASTRANDO, mete y saca aplicaciones de los grupos (soltándolas dentro o fuera, o con «Mover a…»), crea, renombra y
 * borra grupos y elige el icono y el color de cada sección. Se abre desde la barra lateral y desde el Inicio; lo que se guarda manda en los dos y en el móvil.
 * Solo coloca lo que esa persona ya ve: los permisos no cambian. El cálculo vive en lib/layout/menu-personal.ts (con pruebas).
 */
export function EditorDelMenu({ abierto, onCambio, apps, puesto, menu, onGuardar }: { abierto: boolean; onCambio: (a: boolean) => void; apps: readonly AppConfig[]; puesto: string | null | undefined; menu: MenuPersonal | null; onGuardar: (m: MenuPersonal | null) => Promise<unknown> }) {
  const porId = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps])
  const deSiempre = useMemo(() => new Map(gruposDelMenuPara(puesto).map((g) => [g.id, g])), [puesto])
  const inicial = useCallback(() => estadoDelEditor(menuDeLaPersona(apps, gruposDelMenuPara(puesto), menu), menu), [apps, puesto, menu])
  const [estado, setEstado] = useState<EstadoDelEditor>(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ajuste, setAjuste] = useState<{ id: string; que: 'color' | 'icono' } | null>(null)
  const [confirmarRestablecer, setConfirmarRestablecer] = useState(false)
  const [activa, setActiva] = useState<string | null>(null)
  const [recienCreado, setRecienCreado] = useState<string | null>(null)
  // Cada vez que se abre, desde lo que hay guardado
  useEffect(() => {
    if (!abierto) return
    setEstado(inicial())
    setError(null)
    setAjuste(null)
    setConfirmarRestablecer(false)
  }, [abierto, inicial])

  const estadoRef = useRef(estado)
  estadoRef.current = estado

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  /**
   * Dónde cae lo que se arrastra. Un GRUPO solo entre las entradas de arriba. Una APLICACIÓN: lo más concreto bajo el puntero (otra aplicación, el hueco de un grupo o una
   * entrada de arriba); soltarla sobre la cabecera de un grupo la deja ARRIBA, junto al grupo; para meterla, se suelta en su hueco.
   */
  const colision: CollisionDetection = useCallback((args) => {
    const id = String(args.active.id)
    if (id.startsWith('grupo:')) return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => estadoRef.current.raiz.includes(String(c.id))) })
    const bajo = pointerWithin(args)
    const lista = (bajo.length ? bajo : rectIntersection(args)).map((c) => String(c.id)).filter((x) => x !== id)
    const otraApp = lista.find((x) => x.startsWith('app:'))
    if (otraApp) return [{ id: otraApp }]
    const hueco = lista.find((x) => x.startsWith('zona:'))
    if (hueco) return [{ id: hueco }]
    return lista.length ? [{ id: lista[0] }] : []
  }, [])

  /** El contenedor de destino según sobre qué está: un hueco de grupo, una entrada (el suyo) o la lista de arriba */
  const destinoDe = (e: EstadoDelEditor, sobre: string): string | null => {
    if (sobre === 'zona:raiz') return 'raiz'
    if (sobre.startsWith('zona:')) return sobre.slice('zona:'.length)
    return contenedorDe(e, sobre)
  }

  const alEmpezar = (ev: DragStartEvent) => {
    setActiva(String(ev.active.id))
    setAjuste(null)
  }
  const alPasar = (ev: DragOverEvent) => {
    const id = String(ev.active.id)
    if (!ev.over || id.startsWith('grupo:')) return
    const sobre = String(ev.over.id)
    setEstado((e) => {
      const desde = contenedorDe(e, id)
      const hacia = destinoDe(e, sobre)
      if (!desde || !hacia || desde === hacia) return e
      const t = ev.active.rect.current.translated
      const detras = Boolean(t && t.top + t.height / 2 > ev.over!.rect.top + ev.over!.rect.height / 2)
      const lista = hacia === 'raiz' ? e.raiz : (e.hijos[hacia] ?? [])
      const i = lista.indexOf(sobre)
      const antesDe = i < 0 ? null : detras ? (lista[i + 1] ?? null) : sobre
      return moverEnElEditor(e, id, hacia, antesDe)
    })
  }
  const alSoltar = (ev: DragEndEvent) => {
    setActiva(null)
    const id = String(ev.active.id)
    if (!ev.over) return
    const sobre = String(ev.over.id)
    setEstado((e) => {
      const donde = contenedorDe(e, id)
      if (!donde || destinoDe(e, sobre) !== donde) return e
      const lista = donde === 'raiz' ? e.raiz : e.hijos[donde]
      const a = lista.indexOf(id)
      const b = lista.indexOf(sobre)
      if (a < 0 || b < 0 || a === b) return e
      const nueva = arrayMove(lista, a, b)
      return donde === 'raiz' ? { ...e, raiz: nueva } : { ...e, hijos: { ...e.hijos, [donde]: nueva } }
    })
  }

  const cambiarGrupo = (id: string, cambio: Partial<{ nombre: string; icono: string | null; color: string }>) =>
    setEstado((e) => ({ ...e, grupos: { ...e.grupos, [id]: { ...e.grupos[id], ...cambio } } }))

  /** «Mover a…»: la misma operación que arrastrar, para quien prefiera no arrastrar (o en una pantalla pequeña) */
  const moverA = (clave: string, hacia: string) =>
    setEstado((e) => {
      if (hacia !== 'raiz') return moverEnElEditor(e, clave, hacia, null)
      // Fuera del grupo: justo detrás del grupo del que sale
      const desde = contenedorDe(e, clave)
      const i = desde && desde !== 'raiz' ? e.raiz.indexOf(claveGrupo(desde)) : -1
      return moverEnElEditor(e, clave, 'raiz', i >= 0 ? (e.raiz[i + 1] ?? null) : null)
    })

  const nuevoGrupo = () => {
    const id = `p-${Date.now().toString(36)}`
    setEstado((e) => grupoNuevoEnElEditor(e, id))
    setRecienCreado(id)
  }

  const guardar = async (m: MenuPersonal | null) => {
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(m)
      onCambio(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido guardar el menú.')
    } finally {
      setGuardando(false)
    }
  }

  const grupos = estado.raiz.filter((k) => k.startsWith('grupo:')).map((k) => k.slice('grupo:'.length))
  const nombreDeClave = (k: string) => (k.startsWith('app:') ? (porId.get(k.slice(4))?.name ?? k) : (estado.grupos[k.slice(6)]?.nombre ?? 'Grupo'))

  const filaApp = (k: string, dentroDe: string | null) => {
    const a = porId.get(k.slice('app:'.length))
    if (!a) return null
    return <FilaApp key={k} id={k} app={a} dentroDe={dentroDe} grupos={grupos} nombreDe={(g) => estado.grupos[g]?.nombre ?? 'Grupo'} onMover={(hacia) => moverA(k, hacia)} />
  }

  return (
    <PanelLateral
      abierto={abierto}
      onCambio={onCambio}
      titulo="Editar menú"
      descripcion="Arrastra para ordenar. Suelta una app dentro de un grupo para meterla, o fuera para sacarla."
      icono={LayoutList}
      ancho={520}
      pie={
        <div className="flex w-full flex-wrap items-center gap-2">
          {confirmarRestablecer ? (
            <span className="flex items-center gap-2 text-[12.5px] text-[var(--ls-t2)]">
              ¿Volver al menú de siempre?
              <Boton tamano="sm" variante="peligro" cargando={guardando} onClick={() => guardar(null)}>
                Sí, restablecer
              </Boton>
              <Boton tamano="sm" variante="fantasma" onClick={() => setConfirmarRestablecer(false)}>
                No
              </Boton>
            </span>
          ) : (
            <Boton tamano="sm" variante="fantasma" icono={RotateCcw} onClick={() => setConfirmarRestablecer(true)} disabled={!menu}>
              Restablecer
            </Boton>
          )}
          <span className="flex-1" />
          <Boton tamano="sm" variante="secundario" onClick={() => onCambio(false)}>
            Cancelar
          </Boton>
          <Boton tamano="sm" variante="primario" cargando={guardando} onClick={() => guardar(menuDelEditor(estado))}>
            Guardar
          </Boton>
        </div>
      }
    >
      <div className="space-y-3 px-5 py-4">
        {error && <p className="rounded-[10px] border border-[color-mix(in_srgb,#F87171_45%,transparent)] bg-[color-mix(in_srgb,#F87171_10%,transparent)] px-3 py-2 text-[12.5px] text-[#FCA5A5]">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Boton tamano="sm" variante="secundario" icono={FolderPlus} onClick={nuevoGrupo}>
            Nuevo grupo
          </Boton>
          <span className="flex-1" />
          <span className="text-[12px] text-[var(--ls-t3)]">Color de «Tus apps»</span>
          <BotonColor color={estado.colorSueltas} abierto={ajuste?.id === '__sueltas'} onClick={() => setAjuste((x) => (x?.id === '__sueltas' ? null : { id: '__sueltas', que: 'color' }))} />
        </div>
        {ajuste?.id === '__sueltas' && <Paleta actual={estado.colorSueltas} onElegir={(c) => (setEstado((e) => ({ ...e, colorSueltas: c })), setAjuste(null))} />}

        <DndContext sensors={sensores} collisionDetection={colision} onDragStart={alEmpezar} onDragOver={alPasar} onDragEnd={alSoltar} onDragCancel={() => setActiva(null)}>
          <ZonaRaiz>
            <SortableContext items={estado.raiz} strategy={verticalListSortingStrategy}>
              {estado.raiz.map((k) => {
                if (k.startsWith('app:')) return filaApp(k, null)
                const id = k.slice('grupo:'.length)
                const g = estado.grupos[id]
                if (!g) return null
                const Icono = iconoDeGrupo(g.icono) ?? deSiempre.get(id)?.icon ?? ICONOS_DE_GRUPO.carpeta
                const hijos = estado.hijos[id] ?? []
                return (
                  <TarjetaGrupo key={k} id={k} color={g.color}>
                    {(asa) => (
                      <>
                        <div className="flex items-center gap-2 px-2 pb-1.5 pt-2">
                          {asa}
                          <button
                            type="button"
                            className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border border-[var(--ls-linea)] transition-colors hover:border-[var(--ls-linea2)]"
                            style={{ color: g.color, background: `color-mix(in srgb, ${g.color} 14%, transparent)` }}
                            onClick={() => setAjuste((x) => (x?.id === id && x.que === 'icono' ? null : { id, que: 'icono' }))}
                            title="Cambiar el icono"
                            aria-label={`Cambiar el icono de ${g.nombre}`}
                          >
                            <Icono className="h-4 w-4" aria-hidden />
                          </button>
                          <input
                            value={g.nombre}
                            onChange={(ev) => cambiarGrupo(id, { nombre: ev.target.value.slice(0, 40) })}
                            autoFocus={recienCreado === id}
                            onFocus={(ev) => recienCreado === id && (ev.currentTarget.select(), setRecienCreado(null))}
                            className="h-8 min-w-0 flex-1 rounded-[8px] border border-transparent bg-transparent px-2 text-[13.5px] font-semibold text-[var(--ls-t1)] outline-none transition-colors hover:border-[var(--ls-linea)] focus:border-[var(--ls-linea2)] focus:bg-[var(--ls-sup2)]"
                            aria-label="Nombre del grupo"
                          />
                          <span className="flex-none text-[11.5px] tabular-nums text-[var(--ls-t3)]">{hijos.length}</span>
                          <BotonColor color={g.color} abierto={ajuste?.id === id && ajuste.que === 'color'} onClick={() => setAjuste((x) => (x?.id === id && x.que === 'color' ? null : { id, que: 'color' }))} />
                          <button
                            type="button"
                            className="grid h-8 w-8 flex-none place-items-center rounded-[9px] text-[var(--ls-t3)] transition-colors hover:bg-[color-mix(in_srgb,#F87171_14%,transparent)] hover:text-[#FCA5A5]"
                            onClick={() => setEstado((e) => borrarGrupoDelEditor(e, id))}
                            title="Borrar el grupo (sus apps se quedan sueltas)"
                            aria-label={`Borrar el grupo ${g.nombre}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                        {ajuste?.id === id && ajuste.que === 'color' && (
                          <div className="px-3 pb-2">
                            <Paleta actual={g.color} onElegir={(c) => (cambiarGrupo(id, { color: c }), setAjuste(null))} />
                          </div>
                        )}
                        {ajuste?.id === id && ajuste.que === 'icono' && (
                          <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                            {Object.entries(ICONOS_DE_GRUPO).map(([nombre, I]) => (
                              <button
                                key={nombre}
                                type="button"
                                onClick={() => (cambiarGrupo(id, { icono: nombre }), setAjuste(null))}
                                className="grid h-8 w-8 place-items-center rounded-[8px] border transition-colors"
                                style={{ borderColor: g.icono === nombre ? g.color : 'var(--ls-linea)', color: g.icono === nombre ? g.color : 'var(--ls-t2)' }}
                                aria-label={`Icono ${nombre}`}
                              >
                                <I className="h-4 w-4" aria-hidden />
                              </button>
                            ))}
                          </div>
                        )}
                        <ZonaGrupo id={id} vacio={hijos.length === 0} color={g.color}>
                          <SortableContext items={hijos} strategy={verticalListSortingStrategy}>
                            {hijos.map((h) => filaApp(h, id))}
                          </SortableContext>
                        </ZonaGrupo>
                      </>
                    )}
                  </TarjetaGrupo>
                )
              })}
            </SortableContext>
          </ZonaRaiz>
          <DragOverlay dropAnimation={null}>
            {activa ? (
              <div className="flex h-10 items-center gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 text-[13px] font-medium text-[var(--ls-t1)] shadow-[var(--ls-sombra-3)]">
                <GripVertical className="h-4 w-4 text-[var(--ls-t3)]" aria-hidden />
                {nombreDeClave(activa)}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        <p className="pt-1 text-[11.5px] leading-relaxed text-[var(--ls-t3)]">Solo cambia tu menú: lo que ves en la barra lateral y en el Inicio. Los permisos de cada app siguen igual.</p>
      </div>
    </PanelLateral>
  )
}

/* ------------------------------------------------------------------ */

function ZonaRaiz({ children }: { children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: 'zona:raiz' })
  return (
    <div ref={setNodeRef} className="flex flex-col gap-1.5">
      {children}
    </div>
  )
}

function ZonaGrupo({ id, vacio, color, children }: { id: string; vacio: boolean; color: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `zona:${id}` })
  return (
    <div
      ref={setNodeRef}
      className="mx-2 mb-2 flex min-h-[44px] flex-col gap-1 rounded-[10px] border border-dashed p-1 transition-colors"
      style={{ borderColor: isOver ? color : 'var(--ls-linea)', background: isOver ? `color-mix(in srgb, ${color} 8%, transparent)` : 'transparent' }}
    >
      {children}
      {vacio && <span className="grid min-h-[34px] place-items-center text-[12px] text-[var(--ls-t3)]">Suelta aquí las apps de este grupo</span>}
    </div>
  )
}

function TarjetaGrupo({ id, color, children }: { id: string; color: string; children: (asa: ReactNode) => ReactNode }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id })
  const estilo: CSSProperties = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.45 : 1, borderColor: `color-mix(in srgb, ${color} 35%, var(--ls-linea))` }
  return (
    <div ref={setNodeRef} style={estilo} className="rounded-[13px] border bg-[var(--ls-sup2)]">
      {children(
        <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} className="grid h-8 w-6 flex-none cursor-grab touch-none place-items-center rounded-[7px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)] active:cursor-grabbing" aria-label="Arrastrar el grupo">
          <GripVertical className="h-4 w-4" aria-hidden />
        </button>,
      )}
    </div>
  )
}

function FilaApp({ id, app, dentroDe, grupos, nombreDe, onMover }: { id: string; app: AppConfig; dentroDe: string | null; grupos: string[]; nombreDe: (g: string) => string; onMover: (hacia: string) => void }) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id })
  const Icono = app.icon
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      className="group flex h-10 items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-1 pr-1.5"
    >
      <span {...attributes} {...listeners} className="flex h-full min-w-0 flex-1 cursor-grab touch-none items-center gap-2 active:cursor-grabbing" aria-label={`Arrastrar ${app.name}`}>
        <GripVertical className="h-4 w-4 flex-none text-[var(--ls-t4)] group-hover:text-[var(--ls-t2)]" aria-hidden />
        <Icono className="h-4 w-4 flex-none text-[var(--ls-t2)]" aria-hidden />
        <span className="truncate text-[13px] text-[var(--ls-t1)]">{app.name}</span>
      </span>
      {dentroDe && (
        <button type="button" onClick={() => onMover('raiz')} className="grid h-7 w-7 flex-none place-items-center rounded-[7px] text-[var(--ls-t3)] opacity-0 transition-opacity hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] focus:opacity-100 group-hover:opacity-100" title="Sacar del grupo" aria-label={`Sacar ${app.name} del grupo`}>
          <CornerUpLeft className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
      <select
        value={dentroDe ?? 'raiz'}
        onChange={(e) => onMover(e.target.value)}
        className="h-7 max-w-[8.5rem] flex-none cursor-pointer rounded-[7px] border border-transparent bg-transparent px-1.5 text-[11.5px] text-[var(--ls-t3)] opacity-40 outline-none transition-opacity hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        aria-label={`Mover ${app.name} a`}
        title="Mover a…"
      >
        <option value="raiz">Suelta</option>
        {grupos.map((g) => (
          <option key={g} value={g}>
            {nombreDe(g)}
          </option>
        ))}
      </select>
    </div>
  )
}

function BotonColor({ color, abierto, onClick }: { color: string; abierto: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border transition-colors hover:border-[var(--ls-linea2)]" style={{ borderColor: abierto ? color : 'var(--ls-linea)' }} title="Cambiar el color" aria-label="Cambiar el color" aria-expanded={abierto}>
      <span className="h-4 w-4 rounded-full" style={{ background: color, boxShadow: `0 0 0 3px color-mix(in srgb, ${color} 22%, transparent)` }} />
    </button>
  )
}

function Paleta({ actual, onElegir }: { actual: string; onElegir: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-2">
      {PALETA_DEL_MENU.map((c) => (
        <button key={c} type="button" onClick={() => onElegir(c)} className="grid h-7 w-7 place-items-center rounded-full transition-transform hover:scale-110" style={{ background: c, boxShadow: actual.toUpperCase() === c.toUpperCase() ? `0 0 0 2px var(--ls-sup), 0 0 0 4px ${c}` : 'none' }} aria-label={`Color ${c}`} />
      ))}
    </div>
  )
}


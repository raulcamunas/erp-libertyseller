'use client'

import { Fragment, memo, useCallback, useEffect, useMemo, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import { AlignLeft, ArrowDown, ArrowUp, CalendarDays, ChevronRight, CircleDashed, Eye, EyeOff, FileText, GripVertical, History, Lock, Mail, MessageCircle, MessageSquare, PanelRightOpen, Paperclip, Phone, Plus, SlidersHorizontal, Type, UserRound, Users, Video } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { CalendarPerson } from '@/lib/types/appointments'
import { crmContact, type CrmClient, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import type { AlcanceDelCrm } from '@/lib/crm/acceso'
import { estadoDeLaAccion } from '@/lib/crm/lista'
import { ESTADO_EN_LA_TABLA, FASES_EN_ORDEN, nombreDeLaFila, type ColumnaOrdenable, type OrdenDeLaTabla } from '@/lib/crm/tabla'
import type { Pestana } from './tipos'
import { COLOR_DE_FASE, comercialQueLoTrajo, EtiquetaDeFase, fechaLarga, fondoNotion, IconoDePagina, PersonaNotion, puntoNotion } from './notion'

/**
 * LA TABLA DEL CRM, COMO LA BASE «LEADS» DE NOTION.
 * =================================================
 * Las mismas columnas que tenía el equipo en Notion y en el mismo orden (el cliente, el comentario, la fecha de llamar, el estado, la propuesta y la persona), y detrás lo que
 * el ERP sabe además: el comercial que lo trajo (el de su cita), el teléfono y el correo, las reuniones de Meet y la última actividad. Se ve como Notion: rejilla de líneas
 * finas, icono de página, etiquetas de estado con sus colores y la fecha escrita entera.
 *
 * El comentario, la fecha y el estado se cambian AHÍ MISMO; la persona (quién lo lleva: Raúl, Mario o el comercial al que se le ha delegado), solo dirección. Un clic en la
 * fila, o en «ABRIR», abre su ficha al lado. Las cabeceras ordenan. Opcionalmente se agrupa por estado, como el «Agrupar» de Notion.
 */

export interface PropsDeLaTabla {
  filas: readonly CrmClientWithDetails[]
  alcance: AlcanceDelCrm
  /** Quién puede llevar un cliente: dirección y los comerciales */
  personas: CalendarPerson[]
  orden: OrdenDeLaTabla | null
  onOrden: (columna: ColumnaOrdenable) => void
  /** El nombre de cada documento de cada cliente (propuestas, contratos…) */
  ficheros: ReadonlyMap<string, readonly string[]>
  reuniones: ReadonlyMap<string, number>
  /** Cuántos comentarios o tomas de contacto tiene cada cliente */
  comentarios: ReadonlyMap<string, number>
  ultimoContacto: ReadonlyMap<string, string>
  seleccionado: string | null
  onAbrir: (id: string, pestana?: Pestana) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
  ahora: number
  /** Para la fila «+ Nuevo» del final; null si no puede dar de alta */
  onNuevo: (() => void) | null
  vacio: ReactNode
  /** El motivo con el que se descartó cada perdido («Descartado: …»), para la columna del comentario */
  motivos: Readonly<Record<string, string>>
  /** Un bloque por estado */
  agrupar: boolean
  /** Cambia cuando la lista es otra (grupo, filtro, vista): las filas vuelven a entrar */
  clave: string
  /** Las columnas que se han quitado con «Propiedades» (como en Notion); el nombre del cliente no se puede quitar */
  ocultas: ReadonlySet<string>
  /** Colocar una fila encima (antes) o debajo de otra arrastrándola; null cuando no se puede (ordenando por una columna, en Cerrados, sin permiso) */
  onMover: ((id: string, destino: string, antes: boolean) => void) | null
}

export type ColumnaId = Exclude<ColumnaOrdenable, 'alta'> | 'telefono' | 'email'

interface Columna {
  id: ColumnaId
  nombre: string
  icono: ReactNode
  ancho: number
  ordenable: boolean
}

const ICONO = 'h-[14px] w-[14px] shrink-0'

const COLUMNAS: readonly Columna[] = [
  { id: 'nombre', nombre: 'Cliente', icono: <Type className={ICONO} />, ancho: 300, ordenable: true },
  { id: 'accion', nombre: 'Comentario', icono: <AlignLeft className={ICONO} />, ancho: 340, ordenable: true },
  { id: 'fecha', nombre: 'Fecha llamar', icono: <CalendarDays className={ICONO} />, ancho: 190, ordenable: true },
  { id: 'estado', nombre: 'Estado', icono: <CircleDashed className={ICONO} />, ancho: 176, ordenable: true },
  { id: 'documentos', nombre: 'Propuesta', icono: <Paperclip className={ICONO} />, ancho: 220, ordenable: true },
  { id: 'responsable', nombre: 'Persona', icono: <Users className={ICONO} />, ancho: 200, ordenable: true },
  { id: 'comercial', nombre: 'Comercial que lo trajo', icono: <UserRound className={ICONO} />, ancho: 190, ordenable: true },
  { id: 'telefono', nombre: 'Teléfono', icono: <Phone className={ICONO} />, ancho: 170, ordenable: false },
  { id: 'email', nombre: 'Email', icono: <Mail className={ICONO} />, ancho: 236, ordenable: false },
  { id: 'reuniones', nombre: 'Reuniones', icono: <Video className={ICONO} />, ancho: 112, ordenable: true },
  { id: 'contacto', nombre: 'Última actividad', icono: <History className={ICONO} />, ancho: 150, ordenable: true },
]

/** De la fase más caliente a la más fría; los cerrados al final */
const ORDEN_DE_LOS_BLOQUES: readonly CrmStage[] = ['negociacion', 'revision_propuesta', 'propuesta_enviada', 'seguimiento', 'nuevo', 'ganado', 'perdido']
const CLAVE_DE_PLEGADOS = 'crm.plegados'
const ALTO_DE_CABECERA = 34
const LINEA = 'border-[var(--ls-linea)]'

function haceCuanto(iso: string, ahora: number): string {
  const dias = Math.floor((ahora - Date.parse(iso)) / 86_400_000)
  if (dias <= 0) return 'Hoy'
  if (dias === 1) return 'Ayer'
  if (dias < 30) return `Hace ${dias} días`
  if (dias < 60) return 'Hace 1 mes'
  if (dias < 365) return `Hace ${Math.floor(dias / 30)} meses`
  return 'Hace más de un año'
}

/** Solo los dígitos, para el enlace de WhatsApp */
const paraWhatsApp = (tel: string) => tel.replace(/[^\d]/g, '')

/* ------------------------------------------------------------------ */
/* Celdas (algunas las usan también la ficha y el tablero)             */
/* ------------------------------------------------------------------ */

/** El estado: la etiqueta de Notion. Si se puede cambiar, un <select> invisible encima (el nativo: va bien con teclado y en el móvil) */
export function PastillaDeEstado({ stage, editable, onCambiar, compacta = false }: { stage: CrmStage; editable: boolean; onCambiar?: (s: CrmStage) => void; compacta?: boolean }) {
  return (
    <span className={`relative inline-flex max-w-full rounded-full ${editable ? 'cursor-pointer hover:opacity-90' : ''}`}>
      <EtiquetaDeFase stage={stage} grande={!compacta} />
      {editable && onCambiar && (
        <select
          aria-label="Estado"
          value={stage}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onCambiar(e.target.value as CrmStage)}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          {FASES_EN_ORDEN.map((f) => (
            <option key={f} value={f}>
              {ESTADO_EN_LA_TABLA[f]}
            </option>
          ))}
        </select>
      )}
    </span>
  )
}

/** Un texto que se edita en la propia celda: clic, se escribe, Intro o salir guarda, Escape deshace */
function TextoEditable({ valor, editable, onGuardar }: { valor: string | null; editable: boolean; onGuardar: (v: string | null) => void }) {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState(valor ?? '')
  if (!editable) return <span className="block truncate" title={valor ?? undefined}>{valor}</span>
  if (!editando) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setBorrador(valor ?? '')
          setEditando(true)
        }}
        title={valor ?? 'Escribir el comentario'}
        className="block h-[26px] w-full truncate rounded-[4px] px-1 text-left hover:bg-[var(--ls-sup2)]"
      >
        {valor || <span className="text-[var(--ls-t4)] opacity-0 group-hover/fila:opacity-100">Vacío</span>}
      </button>
    )
  }
  const terminar = (guardar: boolean) => {
    setEditando(false)
    const limpio = borrador.trim()
    if (guardar && limpio !== (valor ?? '').trim()) onGuardar(limpio || null)
  }
  return (
    <input
      autoFocus
      value={borrador}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setBorrador(e.target.value)}
      onBlur={() => terminar(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') terminar(true)
        if (e.key === 'Escape') terminar(false)
      }}
      maxLength={500}
      className="block h-[26px] w-full rounded-[4px] bg-[var(--ls-sup2)] px-1 text-[var(--ls-t1)] outline-none shadow-[0_0_0_1.5px_var(--ls-acc-graf)]"
    />
  )
}

/** La fecha de llamar, escrita entera como en Notion. Si ya pasó, en rojo; si es hoy, en naranja. Encima, el calendario nativo para cambiarla */
export function FechaEditable({ dia, editable, abierto, ahora, onGuardar }: { dia: string | null; editable: boolean; abierto: boolean; ahora: number; onGuardar: (d: string | null) => void }) {
  const estado = abierto ? estadoDeLaAccion(dia, ahora) : null
  const color = estado === 'vencida' ? 'var(--nt-rojo-punto)' : estado === 'hoy' ? 'var(--nt-naranja-punto)' : undefined
  const texto = dia ? fechaLarga(dia) : null
  if (!editable) return <span className="truncate" style={{ color }}>{texto}</span>
  return (
    <span className="relative flex h-[26px] items-center rounded-[4px] px-1 hover:bg-[var(--ls-sup2)]" onClick={(e) => e.stopPropagation()}>
      <span className="pointer-events-none truncate" style={{ color }}>
        {texto ?? <span className="text-[var(--ls-t4)] opacity-0 group-hover/fila:opacity-100">Vacío</span>}
      </span>
      <input
        type="date"
        aria-label="Fecha de llamar"
        value={dia?.slice(0, 10) ?? ''}
        onChange={(e) => onGuardar(e.target.value || null)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
      />
    </span>
  )
}

/** La persona con su redondel (en el tablero, solo el redondel) */
export function Persona({ p, pequena = false }: { p: CalendarPerson | null | undefined; pequena?: boolean }) {
  return <PersonaNotion p={p} sinNombre={pequena} vacio={pequena ? '' : 'Sin asignar'} />
}

/** Los ficheros como en Notion: una pastilla por documento con su nombre */
function Ficheros({ nombres, onClick }: { nombres: readonly string[]; onClick: () => void }) {
  if (nombres.length === 0) return null
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className="flex min-w-0 items-center gap-1"
      title={nombres.join('\n')}
    >
      {nombres.slice(0, 2).map((n, i) => (
        <span key={i} className={`inline-flex h-[22px] min-w-0 ${nombres.length === 1 ? 'max-w-[200px]' : 'max-w-[100px]'} items-center gap-1 rounded-[4px] bg-[var(--ls-sup2)] px-1.5 text-[12px] text-[var(--ls-t1)] shadow-[inset_0_0_0_1px_var(--ls-linea)] hover:bg-[var(--ls-sup3)]`}>
          <FileText className="h-3 w-3 shrink-0 text-[var(--ls-t3)]" strokeWidth={1.7} />
          <span className="truncate">{n.replace(/\.pdf$/i, '')}</span>
        </span>
      ))}
      {nombres.length > 2 && <span className="text-[12px] text-[var(--ls-t3)]">+{nombres.length - 2}</span>}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* La fila                                                             */
/* ------------------------------------------------------------------ */

interface PropsDeFila {
  c: CrmClientWithDetails
  activa: boolean
  alcance: AlcanceDelCrm
  personas: CalendarPerson[]
  ficheros: readonly string[]
  reuniones: number
  comentarios: number
  ultimo: string | undefined
  motivo: string | undefined
  ahora: number
  indice: number
  /** Las columnas que se ven, en su orden */
  columnas: readonly ColumnaId[]
  onAbrir: (id: string, pestana?: Pestana) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
  /** Colocar la fila a mano arrastrándola (null: no se puede ahora, p. ej. ordenando por una columna) */
  arrastre: Arrastre | null
  /** Dónde caería la fila que se arrastra: encima o debajo de esta (la raya naranja) */
  marca: 'antes' | 'despues' | null
  /** Esta es la fila que se está arrastrando */
  levantada: boolean
}

interface Arrastre {
  empezar: (id: string) => void
  encima: (id: string, antes: boolean) => void
  soltar: (id: string, destino: string, antes: boolean) => void
  terminar: () => void
}

/** El tipo del dato que lleva una fila al arrastrarla (para no aceptar ficheros ni texto de fuera) */
const TIPO_DE_FILA = 'text/x-crm-fila'
const mitadDeArriba = (e: DragEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect()
  return e.clientY < r.top + r.height / 2
}

const SIN_FICHEROS: readonly string[] = []

const FilaDeLaTabla = memo(function FilaDeLaTabla({ c, activa, alcance, personas, ficheros, reuniones, comentarios, ultimo, motivo, ahora, indice, columnas, onAbrir, onGuardar, arrastre, marca, levantada }: PropsDeFila) {
  const { titulo, persona } = nombreDeLaFila(c)
  const k = crmContact(c)
  const lleva = personas.find((p) => p.id === c.owner_id) ?? c.owner ?? null
  const trajo = comercialQueLoTrajo(c)
  const abierto = c.stage !== 'ganado' && c.stage !== 'perdido'
  const celda = `h-[37px] px-2 align-middle whitespace-nowrap border-b border-r ${LINEA} text-[13.5px] font-[450] text-[var(--ls-t1)]`
  // Delegado: lo lleva un comercial y no dirección (en Notion era el estado «Alejandro» o «Daniela»)
  const delegado = !!lleva && lleva.role !== 'admin'

  // Cada columna, su celda: solo se pintan las que se ven (las demás se quitan con «Propiedades»)
  const ultima = columnas[columnas.length - 1]
  const fin = (id: ColumnaId) => (id === ultima ? ' !border-r-0' : '')
  const celdas: Record<ColumnaId, () => ReactNode> = {
    nombre: () => (
        <td key="nombre" className={`${celda} sticky left-0 z-10 bg-[var(--crm-fija,var(--ls-fondo))]${fin('nombre')}`} style={{ width: COLUMNAS[0].ancho, maxWidth: COLUMNAS[0].ancho }}>
          <span className="flex min-w-0 items-center gap-[7px]">
            {arrastre ? (
              // La manija para colocar la fila (como los ⋮⋮ de Notion): aparece al pasar por la fila, en el sitio del icono de la página
              <span
                draggable
                onDragStart={(e) => {
                  e.stopPropagation()
                  const tr = e.currentTarget.closest('tr')
                  if (tr) e.dataTransfer.setDragImage(tr, 28, 18)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData(TIPO_DE_FILA, c.id)
                  arrastre.empezar(c.id)
                }}
                onDragEnd={arrastre.terminar}
                onClick={(e) => e.stopPropagation()}
                className="relative -ml-[2px] flex h-[24px] w-[19px] shrink-0 cursor-grab items-center justify-center rounded-[4px] hover:bg-[var(--ls-sup3)] active:cursor-grabbing"
                title="Arrastra para subir o bajar la fila"
                aria-label="Arrastrar para reordenar"
              >
                <IconoDePagina className="transition-opacity group-hover/fila:opacity-0" />
                <GripVertical className="absolute h-4 w-4 text-[var(--ls-t2)] opacity-0 transition-opacity group-hover/fila:opacity-100" />
              </span>
            ) : (
              <IconoDePagina />
            )}
            <span className="min-w-0 truncate font-[560]" title={persona ? `${titulo} - ${persona}` : titulo}>
              {titulo}
              {persona && <span className="font-[450] text-[var(--ls-t3)]"> - {persona}</span>}
            </span>
            {comentarios > 0 && (
              <span className="inline-flex shrink-0 items-center gap-[3px] text-[12px] text-[var(--ls-t3)]" title={`${comentarios} ${comentarios === 1 ? 'comentario' : 'comentarios'}`}>
                <MessageSquare className="h-3 w-3" strokeWidth={1.8} />
                {comentarios}
              </span>
            )}
            <span className="flex-1" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onAbrir(c.id)
              }}
              className="hidden h-[22px] shrink-0 items-center gap-1 rounded-[5px] bg-[var(--ls-sup2)] px-1.5 text-[10.5px] font-semibold tracking-[0.04em] text-[var(--ls-t2)] shadow-[inset_0_0_0_1px_var(--ls-linea2)] hover:bg-[var(--ls-sup3)] group-hover/fila:inline-flex"
            >
              <PanelRightOpen className="h-3 w-3" /> ABRIR
            </button>
          </span>
        </td>
    ),
    accion: () => (
        <td key="accion" className={`${celda}${fin('accion')}`} style={{ maxWidth: 340 }}>
          {c.stage === 'perdido' && !c.next_action && motivo ? (
            <span className="block truncate italic text-[var(--ls-t3)]" title={motivo}>
              {motivo}
            </span>
          ) : (
            <TextoEditable valor={c.next_action} editable={alcance.puedeMover} onGuardar={(v) => void onGuardar(c, { next_action: v })} />
          )}
        </td>
    ),
    fecha: () => (
        <td key="fecha" className={`${celda}${fin('fecha')}`}>
          <FechaEditable dia={c.next_action_date} editable={alcance.puedeMover} abierto={abierto} ahora={ahora} onGuardar={(d) => void onGuardar(c, { next_action_date: d })} />
        </td>
    ),
    estado: () => (
        <td key="estado" className={`${celda}${fin('estado')}`}>
          <PastillaDeEstado stage={c.stage} editable={alcance.puedeMover} compacta onCambiar={(s) => void onGuardar(c, { stage: s })} />
        </td>
    ),
    documentos: () => (
        <td key="documentos" className={`${celda}${fin('documentos')}`} style={{ maxWidth: 220 }}>
          <Ficheros nombres={ficheros} onClick={() => onAbrir(c.id, 'seguimiento')} />
        </td>
    ),
    responsable: () => (
        <td key="responsable" className={`${celda}${fin('responsable')}`}>
          <span className="relative flex max-w-[192px] items-center gap-1.5">
            <PersonaNotion p={lleva} />
            {delegado && <span className="shrink-0 rounded-[3px] px-1 text-[10.5px] text-[var(--ls-t3)] shadow-[inset_0_0_0_1px_var(--ls-linea2)]" title="Dirección se lo ha delegado">delegado</span>}
            {alcance.puedeImportes && (
              <select
                aria-label="Persona"
                value={c.owner_id ?? ''}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => void onGuardar(c, { owner_id: e.target.value || null })}
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                <option value="">Sin asignar</option>
                <OpcionesDePersona personas={personas} />
              </select>
            )}
          </span>
        </td>
    ),
    comercial: () => (
        <td key="comercial" className={`${celda}${fin('comercial')}`}>
          <PersonaNotion p={trajo} />
        </td>
    ),
    telefono: () => (
        <td key="telefono" className={`${celda}${fin('telefono')}`}>
          {k.phone && (
            <span className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <a href={`tel:${k.phone}`} className="truncate tabular-nums hover:underline" title="Llamar">
                {k.phone}
              </a>
              <a
                href={`https://wa.me/${paraWhatsApp(k.phone)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--nt-verde-punto)] group-hover/fila:flex"
                title="Abrir WhatsApp"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </a>
            </span>
          )}
        </td>
    ),
    email: () => (
        <td key="email" className={`${celda}${fin('email')}`} style={{ maxWidth: 236 }}>
          {k.email && (
            <a href={`mailto:${k.email}`} onClick={(e) => e.stopPropagation()} className="block truncate hover:underline" title={k.email}>
              {k.email}
            </a>
          )}
        </td>
    ),
    reuniones: () => (
        <td key="reuniones" className={`${celda}${fin('reuniones')}`}>
          {reuniones > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onAbrir(c.id, 'reunion')
              }}
              className="inline-flex h-[22px] items-center gap-1 rounded-[4px] px-1 text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
              title="Ver las reuniones y sus transcripciones"
            >
              <Video className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span className="tabular-nums">{reuniones}</span>
            </button>
          )}
        </td>
    ),
    contacto: () => (
        <td key="contacto" className={`${celda} text-[var(--ls-t2)]${fin('contacto')}`}>{ultimo && <span title={new Date(ultimo).toLocaleString('es-ES')}>{haceCuanto(ultimo, ahora)}</span>}</td>
    ),
  }

  return (
    <tr
      className={`group/fila crm-fila cursor-pointer hover:[&>td]:bg-[var(--ls-sup)] ${activa ? '[&>td]:!bg-[var(--ls-sel)]' : ''} ${marca === 'antes' ? '[&>td]:shadow-[inset_0_2px_0_var(--ls-acc)]' : marca === 'despues' ? '[&>td]:shadow-[inset_0_-2px_0_var(--ls-acc)]' : ''} ${levantada ? 'opacity-40' : ''}`}
      style={{ '--crm-retraso': `${Math.min(indice, 26) * 14}ms` } as CSSProperties}
      onClick={() => onAbrir(c.id)}
      onDragOver={
        arrastre
          ? (e) => {
              if (!e.dataTransfer.types.includes(TIPO_DE_FILA)) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              arrastre.encima(c.id, mitadDeArriba(e))
            }
          : undefined
      }
      onDrop={
        arrastre
          ? (e) => {
              const id = e.dataTransfer.getData(TIPO_DE_FILA)
              if (!id) return
              e.preventDefault()
              arrastre.soltar(id, c.id, mitadDeArriba(e))
            }
          : undefined
      }
    >
      {columnas.map((id) => celdas[id]())}
    </tr>
  )
})

/** Las opciones del selector de persona: dirección arriba; los comerciales, para delegar */
export function OpcionesDePersona({ personas }: { personas: CalendarPerson[] }) {
  const direccion = personas.filter((p) => p.role === 'admin')
  const comerciales = personas.filter((p) => p.role !== 'admin')
  return (
    <>
      {direccion.length > 0 && (
        <optgroup label="Dirección">
          {direccion.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || p.email}
            </option>
          ))}
        </optgroup>
      )}
      {comerciales.length > 0 && (
        <optgroup label="Delegar a un comercial">
          {comerciales.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name || p.email}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* La cabecera de un bloque (agrupada por estado)                      */
/* ------------------------------------------------------------------ */

function CabeceraDeBloque({ stage, n, vencidas, plegado, columnas, onPlegar }: { stage: CrmStage; n: number; vencidas: number; plegado: boolean; columnas: number; onPlegar: () => void }) {
  return (
    <tr>
      <td colSpan={columnas} className={`sticky z-[15] border-b ${LINEA} bg-[var(--crm-fija,var(--ls-fondo))] p-0`} style={{ top: ALTO_DE_CABECERA }}>
        <button type="button" onClick={onPlegar} aria-expanded={!plegado} className="sticky left-0 flex h-[40px] items-center gap-2 px-1.5 pt-1 text-left">
          <ChevronRight className="h-4 w-4 text-[var(--ls-t3)]" style={{ transform: plegado ? 'none' : 'rotate(90deg)', transition: 'transform .18s' }} />
          <EtiquetaDeFase stage={stage} grande />
          <span className="text-[13px] tabular-nums text-[var(--ls-t3)]">{n}</span>
          {vencidas > 0 && (
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--nt-rojo-punto)' }}>
              · {vencidas} {vencidas === 1 ? 'fecha pasada' : 'fechas pasadas'}
            </span>
          )}
        </button>
      </td>
    </tr>
  )
}

/* ------------------------------------------------------------------ */
/* La tabla                                                            */
/* ------------------------------------------------------------------ */

export function TablaCrm({ filas, alcance, personas, orden, onOrden, ficheros, reuniones, comentarios, ultimoContacto, seleccionado, onAbrir, onGuardar, ahora, onNuevo, vacio, motivos, agrupar, clave, ocultas, onMover }: PropsDeLaTabla) {
  // Arrastrar filas: cuál se ha levantado y dónde caería (la raya encima o debajo de una fila)
  const [levantada, setLevantada] = useState<string | null>(null)
  const [marca, setMarca] = useState<{ id: string; antes: boolean } | null>(null)
  const terminar = useCallback(() => {
    setLevantada(null)
    setMarca(null)
  }, [])
  const arrastre = useMemo<Arrastre | null>(
    () =>
      onMover
        ? {
            empezar: (id) => setLevantada(id),
            encima: (id, antes) => setMarca((m) => (m && m.id === id && m.antes === antes ? m : { id, antes })),
            soltar: (id, destino, antes) => {
              terminar()
              onMover(id, destino, antes)
            },
            terminar,
          }
        : null,
    [onMover, terminar]
  )
  // Las propuestas en PDF son de dirección: a los demás no se les cargan, así que la columna ni aparece. El resto, las que no se hayan quitado
  const COLUMNAS_VISIBLES = useMemo(() => columnasPosibles(alcance.esDireccion).filter((col) => col.id === 'nombre' || !ocultas.has(col.id)), [alcance.esDireccion, ocultas])
  const idsVisibles = useMemo(() => COLUMNAS_VISIBLES.map((col) => col.id), [COLUMNAS_VISIBLES])

  // Los bloques plegados se recuerdan en este navegador
  const [plegados, setPlegados] = useState<ReadonlySet<CrmStage>>(new Set())
  useEffect(() => {
    try {
      const guardado = JSON.parse(window.localStorage.getItem(CLAVE_DE_PLEGADOS) ?? '[]')
      if (Array.isArray(guardado)) setPlegados(new Set(guardado.filter((s): s is CrmStage => typeof s === 'string' && s in COLOR_DE_FASE)))
    } catch {
      /* nada guardado */
    }
  }, [])
  const plegar = (s: CrmStage) =>
    setPlegados((prev) => {
      const n = new Set(prev)
      if (n.has(s)) n.delete(s)
      else n.add(s)
      window.localStorage.setItem(CLAVE_DE_PLEGADOS, JSON.stringify([...n]))
      return n
    })

  // Agrupar por estado no tiene sentido si se está ordenando por estado: entonces va en lista
  const enBloques = agrupar && orden?.columna !== 'estado'
  const bloques = useMemo(() => {
    if (!enBloques) return null
    const m = new Map<CrmStage, CrmClientWithDetails[]>()
    for (const c of filas) m.set(c.stage, [...(m.get(c.stage) ?? []), c])
    return ORDEN_DE_LOS_BLOQUES.filter((s) => m.has(s)).map((s) => {
      const lista = m.get(s)!
      const vencidas = s === 'ganado' || s === 'perdido' ? 0 : lista.filter((c) => estadoDeLaAccion(c.next_action_date, ahora) === 'vencida').length
      return { stage: s, lista, vencidas }
    })
  }, [enBloques, filas, ahora])

  let indice = 0
  const fila = (c: CrmClientWithDetails) => (
    <FilaDeLaTabla
      key={c.id}
      c={c}
      activa={c.id === seleccionado}
      alcance={alcance}
      personas={personas}
      ficheros={ficheros.get(c.id) ?? SIN_FICHEROS}
      reuniones={reuniones.get(c.id) ?? 0}
      comentarios={comentarios.get(c.id) ?? 0}
      ultimo={ultimoContacto.get(c.id)}
      motivo={motivos[c.id]}
      ahora={ahora}
      indice={indice++}
      columnas={idsVisibles}
      onAbrir={onAbrir}
      onGuardar={onGuardar}
      arrastre={arrastre}
      marca={marca && levantada && marca.id === c.id && levantada !== c.id ? (marca.antes ? 'antes' : 'despues') : null}
      levantada={levantada === c.id}
    />
  )

  return (
    <div className={`min-h-0 min-w-0 flex-1 overflow-auto border-t ${LINEA}`}>
      <table className="w-full min-w-max border-separate border-spacing-0">
        <colgroup>
          {COLUMNAS_VISIBLES.map((col) => (
            <col key={col.id} style={{ width: col.ancho }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COLUMNAS_VISIBLES.map((col, i) => {
              const activa = orden?.columna === col.id
              const contenido = (
                <span className="inline-flex items-center gap-[6px]">
                  {col.icono}
                  {col.nombre}
                  {activa && (orden?.sentido === 'asc' ? <ArrowUp className="h-3 w-3 text-[var(--ls-acc)]" /> : <ArrowDown className="h-3 w-3 text-[var(--ls-acc)]" />)}
                </span>
              )
              return (
                <th
                  key={col.id}
                  className={`sticky top-0 whitespace-nowrap border-b ${i < COLUMNAS_VISIBLES.length - 1 ? 'border-r' : ''} ${LINEA} bg-[var(--crm-fija,var(--ls-fondo))] px-2 text-left text-[13px] font-[450] text-[var(--ls-t3)] ${i === 0 ? 'left-0 z-30' : 'z-20'}`}
                  style={{ height: ALTO_DE_CABECERA }}
                  aria-sort={activa ? (orden?.sentido === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {col.ordenable ? (
                    <button type="button" onClick={() => onOrden(col.id as ColumnaOrdenable)} className={`-mx-1 flex h-[26px] w-[calc(100%+8px)] items-center rounded-[4px] px-1 hover:bg-[var(--ls-sup2)] ${activa ? 'text-[var(--ls-t1)]' : ''}`} title="Ordenar">
                      {contenido}
                    </button>
                  ) : (
                    contenido
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody key={clave}>
          {bloques
            ? bloques.map((b) => (
                <Fragment key={b.stage}>
                  <CabeceraDeBloque stage={b.stage} n={b.lista.length} vencidas={b.vencidas} plegado={plegados.has(b.stage)} columnas={COLUMNAS_VISIBLES.length} onPlegar={() => plegar(b.stage)} />
                  {!plegados.has(b.stage) && b.lista.map(fila)}
                </Fragment>
              ))
            : filas.map(fila)}
          {filas.length === 0 && (
            <tr>
              <td colSpan={COLUMNAS_VISIBLES.length} className="p-0">
                {vacio}
              </td>
            </tr>
          )}
          {onNuevo && (
            <tr>
              <td colSpan={COLUMNAS_VISIBLES.length} className={`border-b ${LINEA} p-0`}>
                <button type="button" onClick={onNuevo} className="sticky left-0 flex h-[36px] items-center gap-1.5 px-2 text-[13.5px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
                  <Plus className="h-4 w-4" /> Nuevo cliente
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

/** Para el tablero y el calendario: el fondo y el punto de Notion de cada fase */
export const coloresDeFase = (s: CrmStage) => ({ fondo: fondoNotion(COLOR_DE_FASE[s]), punto: puntoNotion(COLOR_DE_FASE[s]) })

/** Las columnas que puede ver cada uno (la «Propuesta» es solo de dirección) */
const columnasPosibles = (esDireccion: boolean) => (esDireccion ? COLUMNAS : COLUMNAS.filter((col) => col.id !== 'documentos'))

/**
 * «PROPIEDADES», COMO EN NOTION: quitar y poner columnas de la tabla con el ojo de cada una. El nombre del cliente no se
 * puede quitar (es el título de la página). Lo que se elige se recuerda en este navegador (lo guarda el hub).
 */
export function MenuDeColumnas({ esDireccion, ocultas, onCambiar }: { esDireccion: boolean; ocultas: ReadonlySet<string>; onCambiar: (ocultas: ReadonlySet<string>) => void }) {
  const posibles = columnasPosibles(esDireccion)
  const quitables = posibles.filter((col) => col.id !== 'nombre')
  const nOcultas = quitables.filter((col) => ocultas.has(col.id)).length
  const alternar = (id: ColumnaId) => {
    const n = new Set(ocultas)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    onCambiar(n)
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] data-[state=open]:bg-[var(--ls-sup2)] data-[state=open]:text-[var(--ls-t1)]"
          title="Propiedades: quitar y poner columnas"
          aria-label="Propiedades: quitar y poner columnas"
        >
          <SlidersHorizontal className={`h-4 w-4 ${nOcultas > 0 ? 'text-[var(--ls-acc)]' : ''}`} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6} className="w-[260px] rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-1.5 text-[var(--ls-t1)] shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between px-2 pb-1.5 pt-1">
          <span className="text-[12px] font-semibold text-[var(--ls-t2)]">Propiedades</span>
          <button
            type="button"
            onClick={() => onCambiar(nOcultas > 0 ? new Set() : new Set(quitables.map((col) => col.id)))}
            className="rounded-[4px] px-1 text-[12px] text-[var(--ls-acc)] hover:bg-[var(--ls-sup2)]"
          >
            {nOcultas > 0 ? 'Mostrar todas' : 'Ocultar todas'}
          </button>
        </div>
        <ul className="flex flex-col">
          {posibles.map((col) => {
            const fija = col.id === 'nombre'
            const visible = fija || !ocultas.has(col.id)
            return (
              <li key={col.id}>
                <button
                  type="button"
                  disabled={fija}
                  onClick={() => alternar(col.id)}
                  aria-pressed={visible}
                  className={`flex h-[30px] w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13.5px] ${fija ? 'cursor-default' : 'hover:bg-[var(--ls-sup2)]'} ${visible ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t4)]'}`}
                >
                  <span className="text-[var(--ls-t3)]">{col.icono}</span>
                  <span className="min-w-0 flex-1 truncate">{col.nombre}</span>
                  {fija ? <Lock className="h-3.5 w-3.5 text-[var(--ls-t4)]" /> : visible ? <Eye className="h-4 w-4 text-[var(--ls-t2)]" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

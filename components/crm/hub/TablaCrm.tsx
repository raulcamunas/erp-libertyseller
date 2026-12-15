'use client'

import { memo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { ArrowDown, ArrowUp, Building2, CalendarCheck, CalendarDays, CircleDot, History, Mail, MessageCircle, MessageSquareText, Paperclip, Phone, Plus, UserRound, Video } from 'lucide-react'
import { CELDA, COLOR_ESTADO, TABLA } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import { colorForAgent, type CalendarPerson } from '@/lib/types/appointments'
import { CRM_STAGE_DOTS, crmContact, type CrmClient, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import type { AlcanceDelCrm } from '@/lib/crm/acceso'
import { estadoDeLaAccion, iniciales } from '@/lib/crm/lista'
import { ETIQUETA_DE_SITUACION, situacionDeLaCita } from '@/lib/crm/pestanas'
import { ESTADO_EN_LA_TABLA, FASES_EN_ORDEN, nombreDeLaFila, type ColumnaOrdenable, type OrdenDeLaTabla } from '@/lib/crm/tabla'
import type { Pestana } from './tipos'

/**
 * LA TABLA DEL CRM, AL ESTILO DE NOTION.
 * ======================================
 * Cada fila, un cliente; cada columna, algo que se trabaja: el estado, el próximo paso y su fecha se cambian AHÍ MISMO (sin abrir nada), la propuesta y las reuniones se cuentan,
 * y el teléfono y el correo están a un clic. Las cabeceras ordenan (arriba, abajo, el orden de siempre). Un clic en la fila abre su ficha al lado.
 *
 * Quién cambia qué es lo de siempre (lib/crm/acceso.ts): estado, próximo paso y fecha, quien puede mover; el responsable, solo dirección.
 */

export interface PropsDeLaTabla {
  filas: readonly CrmClientWithDetails[]
  alcance: AlcanceDelCrm
  team: CalendarPerson[]
  orden: OrdenDeLaTabla | null
  onOrden: (columna: ColumnaOrdenable) => void
  documentos: ReadonlyMap<string, number>
  reuniones: ReadonlyMap<string, number>
  ultimoContacto: ReadonlyMap<string, string>
  seleccionado: string | null
  onAbrir: (id: string, pestana?: Pestana) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
  ahora: number
  /** Para la fila «+ Nuevo» del final; null si no puede dar de alta */
  onNuevo: (() => void) | null
  vacio: ReactNode
  /** El motivo con el que se descartó cada perdido («Descartado: …»), para la columna del próximo paso */
  motivos: Readonly<Record<string, string>>
}

interface Columna {
  id: ColumnaOrdenable | 'telefono' | 'email'
  nombre: string
  icono: ReactNode
  ancho: number
  ordenable: boolean
}

const ICONO = 'h-3 w-3 shrink-0'

const COLUMNAS: readonly Columna[] = [
  { id: 'nombre', nombre: 'Cliente', icono: <Building2 className={ICONO} />, ancho: 236, ordenable: true },
  { id: 'estado', nombre: 'Estado', icono: <CircleDot className={ICONO} />, ancho: 158, ordenable: true },
  { id: 'accion', nombre: 'Próximo paso', icono: <MessageSquareText className={ICONO} />, ancho: 300, ordenable: true },
  { id: 'fecha', nombre: 'Fecha', icono: <CalendarDays className={ICONO} />, ancho: 124, ordenable: true },
  { id: 'documentos', nombre: 'Propuesta', icono: <Paperclip className={ICONO} />, ancho: 92, ordenable: true },
  { id: 'reuniones', nombre: 'Reuniones', icono: <Video className={ICONO} />, ancho: 92, ordenable: true },
  { id: 'responsable', nombre: 'Responsable', icono: <UserRound className={ICONO} />, ancho: 140, ordenable: true },
  { id: 'telefono', nombre: 'Teléfono', icono: <Phone className={ICONO} />, ancho: 150, ordenable: false },
  { id: 'email', nombre: 'Email', icono: <Mail className={ICONO} />, ancho: 210, ordenable: false },
  { id: 'cita', nombre: 'Cita', icono: <CalendarCheck className={ICONO} />, ancho: 168, ordenable: true },
  { id: 'contacto', nombre: 'Última actividad', icono: <History className={ICONO} />, ancho: 118, ordenable: true },
]

const TONO_DE_SITUACION = {
  por_celebrar: 'azul',
  sin_resultado: 'ambar',
  cualificada: 'verde',
  semi_cualificada: 'violeta',
  no_cualificada: 'rojo',
  no_asistio: 'naranja',
  cancelada: 'gris',
  sin_cita: 'gris',
} as const

const fechaCorta = (dia: string) => format(new Date(`${dia.slice(0, 10)}T12:00:00Z`), 'd MMM yyyy', { locale: es })
const conHora = (iso: string) => format(toMadrid(new Date(iso)), 'd MMM · HH:mm', { locale: es })

function haceCuanto(iso: string, ahora: number): string {
  const dias = Math.floor((ahora - Date.parse(iso)) / 86_400_000)
  if (dias <= 0) return 'Hoy'
  if (dias === 1) return 'Ayer'
  if (dias < 30) return `Hace ${dias} d`
  return format(toMadrid(new Date(iso)), 'd MMM', { locale: es })
}

/** Solo los dígitos, para el enlace de WhatsApp */
const paraWhatsApp = (tel: string) => tel.replace(/[^\d]/g, '')

/* ------------------------------------------------------------------ */
/* Celdas                                                              */
/* ------------------------------------------------------------------ */

/** El estado: una pastilla con su color. Si se puede cambiar, un <select> invisible encima (el nativo: va bien con teclado y en el móvil) */
export function PastillaDeEstado({ stage, editable, onCambiar, compacta = false }: { stage: CrmStage; editable: boolean; onCambiar?: (s: CrmStage) => void; compacta?: boolean }) {
  return (
    <span className={`relative inline-flex max-w-full items-center gap-[5px] rounded-[5px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-[7px] ${compacta ? 'h-[19px] text-[11px]' : 'h-[21px] text-[11.5px]'} font-medium text-[var(--ls-t1)] ${editable ? 'cursor-pointer hover:border-[var(--ls-linea3,var(--ls-linea2))] hover:bg-[var(--ls-sup3)]' : ''}`}>
      <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ backgroundColor: CRM_STAGE_DOTS[stage] }} />
      <span className="truncate">{ESTADO_EN_LA_TABLA[stage]}</span>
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
function TextoEditable({ valor, editable, placeholder, onGuardar }: { valor: string | null; editable: boolean; placeholder: string; onGuardar: (v: string | null) => void }) {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState(valor ?? '')
  if (!editable) return <span className={`${TABLA.corta} ${valor ? '' : CELDA.vacia}`} title={valor ?? undefined}>{valor || '—'}</span>
  if (!editando) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setBorrador(valor ?? '')
          setEditando(true)
        }}
        title={valor ?? 'Escribir el próximo paso'}
        className={`${CELDA.editable} text-left ${valor ? '' : CELDA.vacia}`}
      >
        {valor || placeholder}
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
      className={`${CELDA.editable} !text-[var(--ls-t1)]`}
    />
  )
}

/** La fecha del próximo paso: en rojo si ya pasó, en naranja si es hoy */
export function FechaEditable({ dia, editable, abierto, ahora, onGuardar }: { dia: string | null; editable: boolean; abierto: boolean; ahora: number; onGuardar: (d: string | null) => void }) {
  const estado = abierto ? estadoDeLaAccion(dia, ahora) : null
  const color = estado === 'vencida' ? COLOR_ESTADO.rojo : estado === 'hoy' ? COLOR_ESTADO.naranja : undefined
  if (!editable) return <span className={dia ? 'tabular-nums' : CELDA.vacia} style={{ color }}>{dia ? fechaCorta(dia) : '—'}</span>
  return (
    <span className="relative block" onClick={(e) => e.stopPropagation()}>
      <span className={`${CELDA.editable} pointer-events-none tabular-nums ${dia ? '' : CELDA.vacia}`} style={{ color }}>
        {dia ? fechaCorta(dia) : 'Sin fecha'}
      </span>
      <input
        type="date"
        aria-label="Fecha del próximo paso"
        value={dia?.slice(0, 10) ?? ''}
        onChange={(e) => onGuardar(e.target.value || null)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
      />
    </span>
  )
}

export function Persona({ p, pequena = false }: { p: CalendarPerson | null | undefined; pequena?: boolean }) {
  if (!p) return <span className={CELDA.vacia}>Sin asignar</span>
  const nombre = p.full_name || p.email || '?'
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${pequena ? 'h-4 w-4 text-[8px]' : 'h-[18px] w-[18px] text-[8.5px]'}`} style={{ backgroundColor: colorForAgent(p.id, p.calendar_color) }}>
        {iniciales(nombre)}
      </span>
      <span className="truncate">{nombre.split(' ')[0]}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* La fila                                                             */
/* ------------------------------------------------------------------ */

interface PropsDeFila {
  c: CrmClientWithDetails
  activa: boolean
  alcance: AlcanceDelCrm
  team: CalendarPerson[]
  docs: number
  reuniones: number
  ultimo: string | undefined
  motivo: string | undefined
  ahora: number
  onAbrir: (id: string, pestana?: Pestana) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
}

const FilaDeLaTabla = memo(function FilaDeLaTabla({ c, activa, alcance, team, docs, reuniones, ultimo, motivo, ahora, onAbrir, onGuardar }: PropsDeFila) {
  const { titulo, persona } = nombreDeLaFila(c)
  const k = crmContact(c)
  const dueno = team.find((p) => p.id === c.owner_id) ?? null
  const abierto = c.stage !== 'ganado' && c.stage !== 'perdido'
  const situacion = situacionDeLaCita(c, ahora)
  const celda = `${TABLA.celda} !h-[34px]`

  return (
    <tr className={`${TABLA.fila} cursor-pointer ${activa ? TABLA.filaSel : ''}`} onClick={() => onAbrir(c.id)}>
      <td className={`${celda} ${TABLA.celdaFija} ${activa ? '!bg-[var(--ls-sel)]' : ''}`} style={{ width: COLUMNAS[0].ancho, maxWidth: COLUMNAS[0].ancho }}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] text-[9.5px] font-bold text-[var(--ls-t3)]">{iniciales(titulo)}</span>
          <span className="min-w-0 leading-[1.15]">
            <span className="block truncate font-semibold text-[var(--ls-t1)]">{titulo}</span>
            {persona && <span className="block truncate text-[11px] text-[var(--ls-t4)]">{persona}</span>}
          </span>
        </span>
      </td>
      <td className={celda}>
        <PastillaDeEstado stage={c.stage} editable={alcance.puedeMover} onCambiar={(s) => void onGuardar(c, { stage: s })} />
      </td>
      <td className={celda} style={{ maxWidth: 300 }}>
        {c.stage === 'perdido' && !c.next_action && motivo ? (
          <span className={`${TABLA.corta} ${CELDA.vacia} italic`} title={motivo}>
            {motivo}
          </span>
        ) : (
          <TextoEditable valor={c.next_action} editable={alcance.puedeMover} placeholder="Añadir…" onGuardar={(v) => void onGuardar(c, { next_action: v })} />
        )}
      </td>
      <td className={celda}>
        <FechaEditable dia={c.next_action_date} editable={alcance.puedeMover} abierto={abierto} ahora={ahora} onGuardar={(d) => void onGuardar(c, { next_action_date: d })} />
      </td>
      {alcance.esDireccion && (
        <td className={celda}>
          {docs > 0 ? (
            <button type="button" onClick={(e) => { e.stopPropagation(); onAbrir(c.id, 'seguimiento') }} className="inline-flex items-center gap-1 rounded-[4px] px-1 text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" title="Ver los documentos">
              <Paperclip className="h-3 w-3" /> <span className="tabular-nums">{docs}</span>
            </button>
          ) : (
            <span className={CELDA.vacia}>—</span>
          )}
        </td>
      )}
      <td className={celda}>
        {reuniones > 0 ? (
          <button type="button" onClick={(e) => { e.stopPropagation(); onAbrir(c.id, 'reunion') }} className="inline-flex items-center gap-1 rounded-[4px] px-1 text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" title="Ver las reuniones y sus transcripciones">
            <Video className="h-3 w-3" /> <span className="tabular-nums">{reuniones}</span>
          </button>
        ) : (
          <span className={CELDA.vacia}>—</span>
        )}
      </td>
      <td className={celda}>
        <span className="relative flex max-w-[130px] items-center">
          <Persona p={dueno} />
          {alcance.puedeImportes && (
            <select
              aria-label="Responsable"
              value={c.owner_id ?? ''}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => void onGuardar(c, { owner_id: e.target.value || null })}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="">Sin asignar</option>
              {team.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name || p.email}
                </option>
              ))}
            </select>
          )}
        </span>
      </td>
      <td className={celda}>
        {k.phone ? (
          <span className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <a href={`tel:${k.phone}`} className="truncate tabular-nums text-[var(--ls-t2)] hover:text-[var(--ls-acc)]" title="Llamar">
              {k.phone}
            </a>
            <a href={`https://wa.me/${paraWhatsApp(k.phone)}`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[var(--ls-t4)] hover:text-[var(--ls-e-verde)]" title="Abrir WhatsApp">
              <MessageCircle className="h-3 w-3" />
            </a>
          </span>
        ) : (
          <span className={CELDA.vacia}>—</span>
        )}
      </td>
      <td className={celda} style={{ maxWidth: 210 }}>
        {k.email ? (
          <a href={`mailto:${k.email}`} onClick={(e) => e.stopPropagation()} className={`${TABLA.corta} text-[var(--ls-t2)] hover:text-[var(--ls-acc)]`} title={k.email}>
            {k.email}
          </a>
        ) : (
          <span className={CELDA.vacia}>—</span>
        )}
      </td>
      <td className={celda}>
        {c.appointment?.start_time ? (
          <span className="inline-flex items-center gap-1.5" title={ETIQUETA_DE_SITUACION[situacion]}>
            <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ backgroundColor: COLOR_ESTADO[TONO_DE_SITUACION[situacion]] }} />
            <span className="tabular-nums">{conHora(c.appointment.start_time)}</span>
          </span>
        ) : (
          <span className={CELDA.vacia}>Alta manual</span>
        )}
      </td>
      <td className={celda}>{ultimo ? <span className="tabular-nums">{haceCuanto(ultimo, ahora)}</span> : <span className={CELDA.vacia}>—</span>}</td>
    </tr>
  )
})

/* ------------------------------------------------------------------ */
/* La tabla                                                            */
/* ------------------------------------------------------------------ */

export function TablaCrm({ filas, alcance, team, orden, onOrden, documentos, reuniones, ultimoContacto, seleccionado, onAbrir, onGuardar, ahora, onNuevo, vacio, motivos }: PropsDeLaTabla) {
  // Las propuestas en PDF son de dirección: a los demás no se les cargan, así que la columna ni aparece
  const COLUMNAS_VISIBLES = alcance.esDireccion ? COLUMNAS : COLUMNAS.filter((col) => col.id !== 'documentos')
  return (
    <div className={TABLA.caja}>
      <table className={TABLA.tabla}>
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
                <span className="inline-flex items-center gap-1.5">
                  {col.icono}
                  {col.nombre}
                  {activa && (orden?.sentido === 'asc' ? <ArrowUp className="h-3 w-3 text-[var(--ls-acc)]" /> : <ArrowDown className="h-3 w-3 text-[var(--ls-acc)]" />)}
                </span>
              )
              return (
                <th key={col.id} className={`${TABLA.cabecera} !h-[30px] ${i === 0 ? TABLA.cabeceraFija : ''}`} aria-sort={activa ? (orden?.sentido === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {col.ordenable ? (
                    <button type="button" onClick={() => onOrden(col.id as ColumnaOrdenable)} className={`-mx-1 rounded-[4px] px-1 py-0.5 hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)] ${activa ? 'text-[var(--ls-t1)]' : ''}`} title="Ordenar">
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
        <tbody>
          {filas.map((c) => (
            <FilaDeLaTabla
              key={c.id}
              c={c}
              activa={c.id === seleccionado}
              alcance={alcance}
              team={team}
              docs={documentos.get(c.id) ?? 0}
              reuniones={reuniones.get(c.id) ?? 0}
              ultimo={ultimoContacto.get(c.id)}
              motivo={motivos[c.id]}
              ahora={ahora}
              onAbrir={onAbrir}
              onGuardar={onGuardar}
            />
          ))}
          {filas.length === 0 && (
            <tr>
              <td colSpan={COLUMNAS_VISIBLES.length} className="p-0">
                {vacio}
              </td>
            </tr>
          )}
          {onNuevo && (
            <tr>
              <td colSpan={COLUMNAS_VISIBLES.length} className="border-b border-[var(--ls-linea)] p-0">
                <button type="button" onClick={onNuevo} className="sticky left-0 flex h-[32px] items-center gap-1.5 px-3 text-[12px] text-[var(--ls-t4)] hover:text-[var(--ls-t1)]">
                  <Plus className="h-3.5 w-3.5" /> Nuevo cliente
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

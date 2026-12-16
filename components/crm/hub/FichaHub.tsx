'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import { AlertTriangle, Building2, CalendarDays, ExternalLink, Mail, Phone, Video, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import { colorForAgent, type CalendarPerson, AVISO_DE_RESULTADO, type ResultadoDeCita } from '@/lib/types/appointments'
import { CRM_STAGE_LABELS, crmContact, type CrmClientWithDetails, type CrmDocument, type CrmInteraction, type CrmStage } from '@/lib/types/crm'
import type { UserProfile } from '@/lib/supabase/get-user-profile'
import { avanceDeLaPropuesta, leerPlan } from '@/lib/crm/propuesta'
import { lineaDeFases, type EntradaDeFase } from '@/lib/crm/fases'
import type { AlcanceDelCrm } from '@/lib/crm/acceso'
import { COLUMNAS_DE_NOTA, type FilaDeNota } from '@/lib/crm/gemini/tipos'
import { esTablaInexistente, FALTA_MIGRACION_258 } from '@/lib/crm/migracion'
import { iniciales } from '@/lib/crm/lista'
import { Aviso } from './piezas'
import { EtiquetaDeFase, IconoDePagina } from './notion'
import { PESTANAS, type ContextoFicha, type Pestana } from './tipos'
import { PestanaResumen } from './PestanaResumen'
import { PestanaSeguimiento } from './PestanaSeguimiento'
import { PestanaReunion } from './PestanaReunion'
import { PestanaPropuesta } from './PestanaPropuesta'
import { PestanaActividad } from './PestanaActividad'
import { PestanaDocumentos } from './PestanaDocumentos'
import { PestanaDatos } from './PestanaDatos'

/**
 * LA FICHA DEL CLIENTE, EL HUB.
 * ==============================
 * Arriba, quién es y DÓNDE ESTÁ en el proceso (la línea de fases, con fechas y días). Debajo, seis pestañas con todo lo del cliente:
 *
 *   Resumen      lo esencial de un vistazo: siguiente paso, lo último de la reunión, dolores, propuesta
 *   Reunión      las notas de Gemini de Gmail y Drive, desglosadas por la IA, y el guion de la reunión
 *   Propuesta    lo que se le va a proponer (la base de la propuesta en PDF), importes y documentos
 *   Actividad    tomas de contacto e historial de fases
 *   Documentos   propuestas y contratos
 *   Datos        contacto, empresa, cita, responsable y notas internas
 *
 * Esta pantalla es la dueña de los datos de la ficha (tomas de contacto, documentos, historial de fases y notas de reunión, que se leen juntos al abrirla) y de CÓMO SE GUARDA
 * (`patch`); las pestañas solo los pintan y los piden cambiar. Quién puede qué lo dice `alcance` (lib/crm/acceso.ts; la RLS de las migraciones 212 y 261 es el filtro de verdad y
 * aquí se dice lo mismo): dirección lo cambia todo; un manager y un comercial autónomo (en lo suyo) mueven la ficha y apuntan contactos pero no tocan importes, responsable ni el
 * resultado de la cita; cualificar una cita va por la ruta de la agenda y solo lo hace dirección.
 *
 * SI LA MIGRACIÓN 258 NO ESTÁ LANZADA la ficha funciona igual, sin historial ni notas, y lo dice una vez arriba.
 */

interface Props {
  client: CrmClientWithDetails
  team: CalendarPerson[]
  currentUser: UserProfile
  onPatched: (patch: Partial<CrmClientWithDetails>) => void
  /** Lo que esta persona puede hacer con las fichas */
  alcance: AlcanceDelCrm
  /** El historial de fases que ya trajo el servidor para la lista (se refresca al abrir la ficha) */
  historialInicial: EntradaDeFase[]
  /** Si el servidor ya vio que la migración falta */
  migracionFaltaInicial: boolean
  /** Todos los clientes del CRM, en ligero, para asignar una nota de reunión a otro */
  clientes: ReadonlyArray<{ id: string; nombre: string; empresa: string | null }>
  /** Avisa a la lista de que las notas de este cliente han cambiado (se ha analizado una, se ha reasignado…) */
  onNotasCambiadas?: () => void
  /** La pestaña con la que se abre (por defecto, Seguimiento) */
  pestanaInicial?: Pestana
  /** Abierta como panel al lado de la tabla: la X que la cierra */
  onCerrar?: () => void
  /** Avisa a la tabla de que los documentos de este cliente han cambiado (la columna «Propuesta») */
  onDocumentos?: (lista: CrmDocument[]) => void
}

/** Los botones de icono de la barra de arriba de la ficha: más grandes y redondos que los de la tabla */
const ICONO_CABECERA = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]'

export function FichaHub({ client, team, currentUser, onPatched, alcance, historialInicial, migracionFaltaInicial, clientes, onNotasCambiadas, pestanaInicial = 'seguimiento', onCerrar, onDocumentos }: Props) {
  const supabase = createClient()
  const puedeEditar = alcance.puedeMover
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial)
  const [interacciones, setInteracciones] = useState<CrmInteraction[]>([])
  const [documentos, setDocumentos] = useState<CrmDocument[]>([])
  const [historial, setHistorial] = useState<EntradaDeFase[]>(historialInicial)
  const [notas, setNotas] = useState<FilaDeNota[]>([])
  const [cargando, setCargando] = useState(true)
  const [migracionFalta, setMigracionFalta] = useState(migracionFaltaInicial)
  const [cambiandoCita, setCambiandoCita] = useState(false)

  // «Ahora» se refresca cada minuto: los días de cada fase y las acciones vencidas no deben quedarse en el momento de abrir la ficha
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  const appt = client.appointment
  const contacto = crmContact(client)

  // Una ficha nueva empieza en su pestaña de trabajo (o en la que se pidió: la de reuniones al pulsar el contador de la tabla)
  useEffect(() => {
    setPestana(pestanaInicial)
  }, [client.id, pestanaInicial])

  const cargarNotas = useCallback(async () => {
    const { data, error } = await supabase.from('crm_notas_reunion').select(COLUMNAS_DE_NOTA).eq('client_id', client.id).neq('estado', 'ignorada').order('fecha_reunion', { ascending: false, nullsFirst: false })
    if (error) {
      if (esTablaInexistente(error)) setMigracionFalta(true)
      else console.error('No se pudieron leer las notas de reunión:', error)
      return
    }
    setNotas((data ?? []) as unknown as FilaDeNota[])
    onNotasCambiadas?.()
  }, [supabase, client.id, onNotasCambiadas])

  // Todo lo de la ficha se lee junto al abrirla, en paralelo
  useEffect(() => {
    let activo = true
    setCargando(true)
    setNotas([])
    Promise.all([
      supabase.from('crm_interactions').select('*, author:profiles!crm_interactions_author_id_fkey(id, full_name, email, role, calendar_color)').eq('client_id', client.id).order('occurred_at', { ascending: false }),
      supabase.from('crm_documents').select('*').eq('client_id', client.id).order('created_at', { ascending: false }),
      supabase.from('crm_etapas_historial').select('etapa, desde, origen').eq('client_id', client.id).order('desde', { ascending: true }),
      supabase.from('crm_notas_reunion').select(COLUMNAS_DE_NOTA).eq('client_id', client.id).neq('estado', 'ignorada').order('fecha_reunion', { ascending: false, nullsFirst: false }),
    ]).then(([int, docs, hist, nts]) => {
      if (!activo) return
      setInteracciones((int.data as CrmInteraction[]) || [])
      setDocumentos((docs.data as CrmDocument[]) || [])
      if (hist.error) {
        if (esTablaInexistente(hist.error)) setMigracionFalta(true)
      } else setHistorial((hist.data ?? []) as unknown as EntradaDeFase[])
      if (nts.error) {
        if (esTablaInexistente(nts.error)) setMigracionFalta(true)
      } else setNotas((nts.data ?? []) as unknown as FilaDeNota[])
      setCargando(false)
    })
    return () => {
      activo = false
    }
  }, [client.id, supabase])

  // Cuando la fase cambia (aquí o en otro navegador) el disparador de la base anota una fila nueva: se vuelve a leer el historial. Al abrir la ficha no hace falta: ya viene en la
  // primera lectura
  const faseVista = useRef(client.stage)
  useEffect(() => {
    if (migracionFalta || faseVista.current === client.stage) return
    faseVista.current = client.stage
    let activo = true
    supabase
      .from('crm_etapas_historial')
      .select('etapa, desde, origen')
      .eq('client_id', client.id)
      .order('desde', { ascending: true })
      .then(({ data, error }) => {
        if (activo && !error) setHistorial((data ?? []) as unknown as EntradaDeFase[])
      })
    return () => {
      activo = false
    }
  }, [client.id, client.stage, migracionFalta, supabase])

  /** EL EMBUDO ÚNICO de escritura de crm_clients en esta pantalla: la etapa, los campos, el guion y el plan de propuesta pasan por aquí */
  const patch = useCallback(
    async (campos: Partial<CrmClientWithDetails>): Promise<boolean> => {
      if (!puedeEditar) {
        toast.error('No tienes permiso para cambiar esta ficha.')
        return false
      }
      // Solo se mandan los campos tocados: nunca un update completo, para no pisar lo que otra persona esté editando a la vez
      // `.select('id')` para saber CUÁNTAS filas se han tocado: una política de RLS que no deja actualizar no da error, deja 0 filas, y sin esto la ficha creería que se guardó
      const { data, error } = await supabase.from('crm_clients').update(campos).eq('id', client.id).select('id')
      if (error) {
        console.error('Error guardando ficha CRM:', error)
        toast.error(esTablaInexistente(error) ? FALTA_MIGRACION_258 : 'No se pudo guardar el cambio')
        return false
      }
      if (!data || data.length === 0) {
        toast.error('No se ha guardado: tu usuario no puede cambiar esta ficha (si es un manager, falta lanzar la migración 261 en Supabase).')
        return false
      }
      onPatched(campos)
      return true
    },
    [puedeEditar, supabase, client.id, onPatched]
  )

  function commitText(campo: keyof CrmClientWithDetails, valor: string) {
    const limpio = valor.trim() || null
    if ((client[campo] ?? null) === limpio) return
    void patch({ [campo]: limpio } as Partial<CrmClientWithDetails>)
  }

  function commitNumber(campo: 'setup_budget' | 'maintenance_budget' | 'revenue_amount', valor: string) {
    const numero = valor.trim() === '' ? null : Number(valor.replace(',', '.'))
    if (numero !== null && Number.isNaN(numero)) return
    if ((client[campo] ?? null) === numero) return
    void patch({ [campo]: numero })
  }

  /**
   * Cualificar o descualificar la cita.
   *
   * VA POR LA RUTA DE LA AGENDA Y NO POR UN UPDATE DIRECTO: las citas se sincronizan con Google Calendar y esa ruta es la que lleva el `updated_source` y el `sync_status`.
   * Y cualificar es pagar una comisión, así que solo lo hace dirección.
   */
  async function cambiarEstadoCita(estado: ResultadoDeCita) {
    if (!appt || cambiandoCita || !alcance.puedeResultadoDeCita) return
    setCambiandoCita(true)
    const res = await fetch(`/api/appointments/${appt.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: estado }) })
    setCambiandoCita(false)
    if (!res.ok) {
      toast.error('No se pudo cambiar el estado de la cita')
      return
    }
    onPatched({ appointment: { ...appt, status: estado } })
    toast.success(AVISO_DE_RESULTADO[estado])
  }

  async function cambiarFase(etapa: CrmStage) {
    if (etapa === client.stage) return
    const anterior = client.stage
    if (await patch({ stage: etapa })) {
      toast(`Pasa a «${CRM_STAGE_LABELS[etapa]}»`, { action: { label: 'Deshacer', onClick: () => void patch({ stage: anterior }) } })
    }
  }

  // La línea de fases ya no se dibuja arriba, pero Resumen y Actividad la usan (días en la fase, historial)
  const linea = useMemo(() => lineaDeFases(client.stage, historial, new Date(ahora)), [client.stage, historial, ahora])
  const plan = useMemo(() => leerPlan(client.propuesta_plan), [client.propuesta_plan])
  const avance = useMemo(() => avanceDeLaPropuesta(plan, { setup: client.setup_budget, cuota: client.maintenance_budget }), [plan, client.setup_budget, client.maintenance_budget])

  const dueno = team.find((p) => p.id === client.owner_id) ?? null
  const fecha = contacto.meetingAt ? format(toMadrid(contacto.meetingAt), "d 'de' MMMM yyyy · HH:mm", { locale: es }) : null

  const ctx: ContextoFicha = {
    client,
    team,
    currentUser,
    puedeEditar,
    puedeImportes: alcance.puedeImportes,
    puedeVerImportes: alcance.puedeVerImportes,
    puedeResultadoDeCita: alcance.puedeResultadoDeCita,
    esDireccion: alcance.esDireccion,
    patch,
    commitText,
    commitNumber,
    cambiarFase,
    clientes,
    cambiarEstadoCita,
    cambiandoCita,
    interacciones,
    setInteracciones,
    documentos,
    setDocumentos: (lista: CrmDocument[]) => {
      setDocumentos(lista)
      onDocumentos?.(lista)
    },
    historial,
    notas,
    cargando,
    migracionFalta,
    refrescarNotas: cargarNotas,
    irA: setPestana,
    ahora,
  }

  const insigniaDe = (p: Pestana): string | null => {
    if (p === 'reunion') return notas.length > 0 ? String(notas.length) : null
    if (p === 'propuesta') return plan.origen || avance.hechas.length > 0 ? `${avance.hechas.length}/6` : null
    if (p === 'actividad') return interacciones.length > 0 ? String(interacciones.length) : null
    if (p === 'documentos') return documentos.length > 0 ? String(documentos.length) : null
    return null
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---------------- Cabecera: quién es (como el panel de una tarea de Tareas Clientes: barra de iconos, etiquetas, título grande) ---------------- */}
      <div className="shrink-0 bg-[var(--crm-ficha-cabecera,var(--ls-sup))] px-5 pb-0.5 pt-2.5 sm:px-6">
        <div className="flex items-center gap-1">
          <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-[var(--ls-t4)]">
            <IconoDePagina className="!text-[var(--ls-t4)]" />
            <span className="truncate">CRM de clientes</span>
          </span>
          <span className="flex-1" />
          {contacto.email && (
            <a href={`mailto:${contacto.email}`} className={ICONO_CABECERA} title={contacto.email} aria-label="Escribir un correo">
              <Mail className="h-4 w-4" />
            </a>
          )}
          {contacto.phone && (
            <a href={`tel:${contacto.phone}`} className={ICONO_CABECERA} title={contacto.phone} aria-label="Llamar">
              <Phone className="h-4 w-4" />
            </a>
          )}
          {appt?.google_meet_link && (
            <a href={appt.google_meet_link} target="_blank" rel="noopener noreferrer" className={ICONO_CABECERA} title="Enlace de la reunión" aria-label="Enlace de la reunión">
              <Video className="h-4 w-4" />
            </a>
          )}
          {contacto.amazonLink && (
            <a href={contacto.amazonLink} target="_blank" rel="noopener noreferrer" className={ICONO_CABECERA} title="Enlace de Amazon" aria-label="Enlace de Amazon">
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {onCerrar && (
            <button type="button" onClick={onCerrar} className={`${ICONO_CABECERA} ml-1`} title="Cerrar (Esc)" aria-label="Cerrar la ficha">
              <X className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>

        {/* Las etiquetas de arriba: la empresa, el estado y quién lo lleva */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 text-[12.5px] text-[var(--ls-t2)]">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" />
            <span className="truncate">{contacto.company || 'Sin empresa'}</span>
          </span>
          <EtiquetaDeFase stage={client.stage} grande />
          {dueno && (
            <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] pl-1 pr-2.5 text-[12.5px] text-[var(--ls-t2)]" title={`Persona: ${dueno.full_name || dueno.email || ''}`}>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ backgroundColor: colorForAgent(dueno.id, dueno.calendar_color) }}>
                {iniciales(dueno.full_name || dueno.email || '?')}
              </span>
              {(dueno.full_name || dueno.email || '').split(' ')[0]}
              {dueno.role !== 'admin' && <span className="text-[11.5px] text-[var(--ls-t4)]">· delegado</span>}
            </span>
          )}
        </div>

        <h2 className="mt-2 break-words text-[23px] font-bold leading-[1.15] tracking-[-0.022em] text-[var(--ls-t1)] sm:text-[26px]">{contacto.name || 'Cliente'}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--ls-t3)]">
          <CalendarDays className="h-[15px] w-[15px] shrink-0 text-[var(--ls-t4)]" />
          {fecha ? `Reunión el ${fecha}` : 'Dado de alta a mano'}
        </p>
        {/* La línea de fases de arriba se quitó el 16 dic 2026 (Raúl: «quítame esta parte de aquí arriba»): el estado se cambia en «Estado», en Seguimiento */}

        {/* ---------------- Pestañas (subrayadas, como las de Notion) ---------------- */}
        <div className="-mx-1 mt-2.5 flex items-center gap-0.5 overflow-x-auto" role="tablist">
          {PESTANAS.filter((p) => p.id !== 'documentos' || alcance.esDireccion).map((p) => {
            const encendida = pestana === p.id
            const insignia = insigniaDe(p.id)
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={encendida}
                onClick={() => setPestana(p.id)}
                className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-t-[8px] px-2.5 text-[13px] font-medium transition-colors ${encendida ? 'text-[var(--ls-t1)] after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--ls-acc)]' : 'text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]'}`}
              >
                {p.nombre}
                {insignia && <span className={`rounded-full px-1.5 text-[11.5px] tabular-nums ${encendida ? 'bg-[var(--ls-acc-suave)] text-[var(--ls-acc)]' : 'bg-[var(--ls-sup3)] text-[var(--ls-t3)]'}`}>{insignia}</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="h-px shrink-0 bg-[var(--ls-linea)]" />

      {/* ---------------- Cuerpo ---------------- */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--crm-ficha-cuerpo,var(--ls-fondo))] px-4 py-4 sm:px-6">
        {!puedeEditar && (
          <Aviso tono="naranja" icono={<AlertTriangle />} className="mb-3">
            Ficha de solo lectura. Puedes repasarla; cambiarla no está entre tus permisos.
          </Aviso>
        )}
        {puedeEditar && !alcance.esDireccion && (
          <Aviso tono="azul" icono={<AlertTriangle />} className="mb-3">
            Puedes pasar este cliente de fase, descartarlo, cerrarlo y apuntar contactos y notas.{' '}
            {alcance.puedeVerImportes ? 'Los importes, el responsable, la fecha de cierre y el resultado de la cita' : 'El responsable, la fecha de cierre y el resultado de la cita'} los cambia dirección.
          </Aviso>
        )}
        {migracionFalta && puedeEditar && (
          <Aviso tono="ambar" icono={<AlertTriangle />} className="mb-3">
            <span style={{ color: COLOR_ESTADO.ambar }} className="font-semibold">Falta un paso. </span>
            {FALTA_MIGRACION_258} Mientras tanto la ficha funciona sin historial de fases, sin notas de Gemini y sin plan de propuesta.
          </Aviso>
        )}
        {pestana === 'seguimiento' && <PestanaSeguimiento ctx={ctx} />}
        {pestana === 'resumen' && <PestanaResumen ctx={ctx} plan={plan} avance={avance} linea={linea} />}
        {pestana === 'reunion' && <PestanaReunion ctx={ctx} />}
        {pestana === 'propuesta' && <PestanaPropuesta ctx={ctx} plan={plan} avance={avance} />}
        {pestana === 'actividad' && <PestanaActividad ctx={ctx} linea={linea} />}
        {pestana === 'documentos' && <PestanaDocumentos ctx={ctx} />}
        {pestana === 'datos' && <PestanaDatos ctx={ctx} />}
      </div>
    </div>
  )
}

'use client'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import {
  Building2,
  CalendarDays,
  ChevronRight,
  CircleDot,
  Coins,
  FileText,
  Globe2,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquareText,
  Paperclip,
  Phone,
  Send,
  Upload,
  UserRound,
  Users,
  Video,
  EyeOff,
  Eye,
  ExternalLink,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { BOTON, COLOR_ESTADO } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import { colorForAgent } from '@/lib/types/appointments'
import { CRM_INTERACTION_LABELS, crmContact, type CrmDocument, type CrmDocumentKind, type CrmInteraction, type CrmInteractionKind } from '@/lib/types/crm'
import { iniciales } from '@/lib/crm/lista'
import { ESTADO_DE_NOTA } from './etiquetas'
import { FechaEditable, OpcionesDePersona, PastillaDeEstado, Persona } from './TablaCrm'
import { comercialQueLoTrajo, PersonaNotion } from './notion'
import type { ContextoFicha } from './tipos'

/**
 * LA PESTAÑA DE TRABAJO DIARIO DE LA FICHA (la «página» del cliente en Notion).
 * =============================================================================
 * Arriba, las propiedades: estado, responsable, próximo paso y su fecha, cómo contactarle, la cita. Debajo, la conversación del equipo sobre el cliente (las tomas de contacto de
 * siempre, escritas como comentarios), los documentos (las propuestas en PDF) y las reuniones de Meet con su resumen. Todo lo demás —el análisis de la reunión, el plan de la
 * propuesta, los datos— sigue en sus pestañas.
 */

const conHora = (iso: string) => format(toMadrid(new Date(iso)), "d MMM yyyy · HH:mm", { locale: es })
const soloDia = (iso: string) => format(toMadrid(new Date(iso)), "d 'de' MMMM yyyy", { locale: es })
const tamano = (b: number | null) => (b == null ? '' : b > 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const paraWhatsApp = (tel: string) => tel.replace(/[^\d]/g, '')

const TIPOS_DE_COMENTARIO: CrmInteractionKind[] = ['nota', 'llamada', 'whatsapp', 'email', 'reunion']
const TIPOS_DE_DOCUMENTO: Array<{ id: CrmDocumentKind; nombre: string }> = [
  { id: 'propuesta', nombre: 'Propuesta' },
  { id: 'contrato', nombre: 'Contrato' },
  { id: 'otro', nombre: 'Otro' },
]

const ENTRADA =
  'h-[28px] w-full min-w-0 rounded-[6px] border border-transparent bg-transparent px-2 text-[13.5px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] hover:bg-[var(--ls-sup2)] focus:border-[var(--ls-acc-graf)] focus:bg-[var(--ls-sup2)] read-only:hover:bg-transparent'

/** Las tarjetas de la ficha (como las del panel de una tarea de Tareas Clientes): borde suave, esquinas grandes y un poco de luz */
const TARJETA = 'crm-ficha-tarjeta rounded-[14px] border border-[var(--ls-linea2)] bg-[color-mix(in_srgb,var(--ls-sup2)_62%,transparent)]'

/** Una propiedad: icono y nombre a la izquierda, el valor a la derecha (una fila de la tarjeta de propiedades) */
function Propiedad({ icono, nombre, children }: { icono: ReactNode; nombre: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[40px] items-center gap-3 px-3.5 py-[3px]">
      <span className="flex w-[118px] shrink-0 items-center gap-2 text-[13px] leading-tight text-[var(--ls-t3)] sm:w-[170px] [&>svg]:h-[15px] [&>svg]:w-[15px] [&>svg]:shrink-0 [&>svg]:text-[var(--ls-t4)]">
        {icono}
        {nombre}
      </span>
      <div className="flex min-h-[28px] min-w-0 flex-1 items-center text-[13.5px]">{children}</div>
    </div>
  )
}

/** Una sección en su tarjeta: el icono en un cuadradito de color, el título, cuántos hay y lo de la derecha */
function Seccion({ icono, titulo, cuantos, tono = 'var(--ls-acc)', derecha, children }: { icono: ReactNode; titulo: string; cuantos?: number; tono?: string; derecha?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${TARJETA} mt-3 px-3.5 py-3`}>
      <header className="mb-2.5 flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] [&>svg]:h-[15px] [&>svg]:w-[15px]" style={{ color: tono, background: `color-mix(in srgb, ${tono} 15%, transparent)` }}>
          {icono}
        </span>
        <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{titulo}</h3>
        {cuantos !== undefined && cuantos > 0 && <span className="rounded-full bg-[var(--ls-sup3)] px-2 py-[1px] text-[12px] font-semibold tabular-nums text-[var(--ls-t2)]">{cuantos}</span>}
        <span className="flex-1" />
        {derecha}
      </header>
      {children}
    </section>
  )
}

/**
 * LA PROPUESTA QUE SE MANDÓ, A LA VISTA: la última propuesta en PDF, con su nombre y fecha, y el PDF dentro de la ficha (el visor del navegador). Los PDF están en un almacén
 * público (`crm-documents`), así que se pueden enseñar en un marco; «Abrir» lo lleva a una pestaña aparte.
 */
function VistaDeLaPropuesta({ doc, etiqueta }: { doc: CrmDocument; etiqueta: string }) {
  const [vista, setVista] = useState(true)
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[color-mix(in_srgb,var(--ls-e-rojo)_14%,transparent)] text-[var(--ls-e-rojo)]">
          <FileText className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-semibold text-[var(--ls-t1)]" title={doc.filename}>
            {doc.filename}
          </span>
          <span className="block text-[12.5px] text-[var(--ls-t3)]">
            {etiqueta} · enviada el {soloDia(doc.created_at)}
            {doc.file_size ? ` · ${tamano(doc.file_size)}` : ''}
          </span>
        </span>
        <button type="button" onClick={() => setVista((v) => !v)} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--ls-linea2)] px-2.5 text-[12.5px] text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)]">
          <Eye className="h-4 w-4" /> {vista ? 'Ocultar' : 'Ver aquí'}
        </button>
        <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--ls-linea2)] px-2.5 text-[12.5px] text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)]">
          <ExternalLink className="h-4 w-4" /> Abrir
        </a>
      </div>
      {vista && (
        <div className="mt-2.5 overflow-hidden rounded-[10px] border border-[var(--ls-linea2)] bg-white">
          <iframe key={doc.id} src={`${doc.file_url}#navpanes=0&view=FitH`} title={`Propuesta: ${doc.filename}`} loading="lazy" className="block h-[min(640px,70vh)] w-full border-0" />
        </div>
      )}
    </div>
  )
}

/** Un texto de la ficha que se edita en su sitio y se guarda al salir */
function TextoDeFicha({ valor, editable, placeholder, onGuardar }: { valor: string | null; editable: boolean; placeholder: string; onGuardar: (v: string) => void }) {
  const [borrador, setBorrador] = useState(valor ?? '')
  const [ultimo, setUltimo] = useState(valor ?? '')
  // Si cambia desde fuera (tiempo real, la tabla), se recoge
  if ((valor ?? '') !== ultimo) {
    setUltimo(valor ?? '')
    setBorrador(valor ?? '')
  }
  return (
    <input
      readOnly={!editable}
      value={borrador}
      onChange={(e) => setBorrador(e.target.value)}
      onBlur={() => borrador.trim() !== (valor ?? '').trim() && onGuardar(borrador)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      placeholder={editable ? placeholder : '—'}
      className={ENTRADA}
    />
  )
}

export function PestanaSeguimiento({ ctx }: { ctx: ContextoFicha }) {
  const supabase = useMemo(() => createClient(), [])
  const { client, puedeEditar } = ctx
  const k = crmContact(client)
  const appt = client.appointment
  const dueno = ctx.team.find((p) => p.id === client.owner_id) ?? null

  // Los datos de contacto que vienen de la cita son los de la cita (crmContact): solo se escriben aquí los que la cita no trae
  const telDeCita = Boolean(appt?.lead_phone)
  const emailDeCita = Boolean(appt?.lead_email)
  const empresaDeCita = Boolean(appt?.lead_company)

  /* ---------- la conversación ---------- */
  const miPerfil = ctx.team.find((p) => p.id === ctx.currentUser.id)
  const yo = { id: ctx.currentUser.id, full_name: ctx.currentUser.full_name, email: ctx.currentUser.email ?? '', role: ctx.currentUser.role, calendar_color: miPerfil?.calendar_color ?? null } as CrmInteraction['author']
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<CrmInteractionKind>('nota')
  const [enviando, setEnviando] = useState(false)
  const comentarios = useMemo(() => [...ctx.interacciones].sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at)), [ctx.interacciones])

  async function comentar() {
    const cuerpo = texto.trim()
    if (!cuerpo || enviando) return
    setEnviando(true)
    try {
      const { data, error } = await supabase
        .from('crm_interactions')
        .insert({ client_id: client.id, author_id: ctx.currentUser.id, kind: tipo, body: cuerpo, occurred_at: new Date().toISOString() })
        .select('*, author:profiles!crm_interactions_author_id_fkey(id, full_name, email, role, calendar_color)')
        .single()
      if (error) throw error
      // El autor viene en la respuesta (el join de la consulta); si no viniera, es quien lo acaba de escribir
      const nueva = data as CrmInteraction
      ctx.setInteracciones([{ ...nueva, author: nueva.author ?? yo }, ...ctx.interacciones])
      setTexto('')
      setTipo('nota')
    } catch (error) {
      console.error('No se pudo guardar el comentario:', error)
      toast.error('No se pudo guardar el comentario')
    } finally {
      setEnviando(false)
    }
  }

  async function quitarDelCrm() {
    if (!window.confirm('¿Quitar este cliente del CRM? No se borra nada: su cita sigue en la Agenda y desde ella se puede volver a mover al CRM.')) return
    await ctx.patch({ en_crm: false })
  }

  /* ---------- los documentos ---------- */
  const entradaDeFichero = useRef<HTMLInputElement>(null)
  const [tipoDeDocumento, setTipoDeDocumento] = useState<CrmDocumentKind>('propuesta')
  const [subiendo, setSubiendo] = useState(false)

  async function subir(fichero: File) {
    if (fichero.type !== 'application/pdf' && !fichero.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Solo se admiten PDF')
      return
    }
    setSubiendo(true)
    try {
      // El nombre del fichero en el almacén, sin tildes ni símbolos (el almacén no los acepta); el nombre bonito se guarda aparte
      const seguro = fichero.name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._ -]+/g, '').trim() || 'documento.pdf'
      const ruta = `${client.id}/${tipoDeDocumento}/${Date.now()}-${seguro}`
      const { error: errorSubida } = await supabase.storage.from('crm-documents').upload(ruta, fichero, { contentType: 'application/pdf' })
      if (errorSubida) throw errorSubida
      const { data: url } = supabase.storage.from('crm-documents').getPublicUrl(ruta)
      const { data, error } = await supabase
        .from('crm_documents')
        .insert({ client_id: client.id, uploaded_by: ctx.currentUser.id, kind: tipoDeDocumento, file_url: url.publicUrl, file_path: ruta, filename: fichero.name, file_size: fichero.size })
        .select('*')
        .single()
      if (error) throw error
      ctx.setDocumentos([data as CrmDocument, ...ctx.documentos])
      toast.success('Documento subido')
    } catch (error) {
      console.error('No se pudo subir el documento:', error)
      toast.error('No se pudo subir el documento')
    } finally {
      setSubiendo(false)
      if (entradaDeFichero.current) entradaDeFichero.current.value = ''
    }
  }

  const etiquetaDoc = (d: CrmDocument) => TIPOS_DE_DOCUMENTO.find((t) => t.id === d.kind)?.nombre ?? 'Documento'
  // La propuesta que se mandó: la más reciente de tipo «propuesta» (si no hay ninguna marcada así, el último PDF)
  const propuesta = useMemo(() => {
    const porFecha = [...ctx.documentos].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    return porFecha.find((d) => d.kind === 'propuesta') ?? porFecha[0] ?? null
  }, [ctx.documentos])

  return (
    <div className="mx-auto max-w-[820px] pb-8">
      {/* ---------------- Propiedades ---------------- */}
      <div className={`${TARJETA} flex flex-col divide-y divide-[var(--ls-linea)] overflow-hidden`}>
        <Propiedad icono={<CircleDot />} nombre="Estado">
          <PastillaDeEstado stage={client.stage} editable={puedeEditar} onCambiar={(s) => void ctx.cambiarFase(s)} />
        </Propiedad>
        {/* Persona: quién lo lleva, como en Notion (Raúl, Mario o el comercial al que se le delega) */}
        <Propiedad icono={<Users />} nombre="Persona">
          <span className="relative inline-flex h-[28px] items-center gap-2 rounded-[6px] px-2 text-[13.5px] text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)]">
            <Persona p={dueno} />
            {dueno && dueno.role !== 'admin' && <span className="rounded-full px-2 py-[1px] text-[11.5px] text-[var(--ls-t3)] shadow-[inset_0_0_0_1px_var(--ls-linea2)]">delegado</span>}
            {ctx.puedeImportes && (
              <select aria-label="Persona" value={client.owner_id ?? ''} onChange={(e) => void ctx.patch({ owner_id: e.target.value || null })} className="absolute inset-0 cursor-pointer opacity-0">
                <option value="">Sin asignar</option>
                <OpcionesDePersona personas={ctx.team} />
              </select>
            )}
          </span>
        </Propiedad>
        <Propiedad icono={<UserRound />} nombre="Comercial que lo trajo">
          <span className="inline-flex h-[28px] items-center px-2 text-[13.5px]">
            <PersonaNotion p={comercialQueLoTrajo(client)} vacio={client.appointment_id ? 'Sin comercial' : 'Dado de alta a mano'} />
          </span>
        </Propiedad>
        <Propiedad icono={<MessageSquareText />} nombre="Comentario">
          <TextoDeFicha valor={client.next_action} editable={puedeEditar} placeholder="Llamar el jueves para cerrar…" onGuardar={(v) => ctx.commitText('next_action', v)} />
        </Propiedad>
        <Propiedad icono={<CalendarDays />} nombre="Fecha llamar">
          <span className="w-full max-w-[220px] px-2 text-[13.5px]">
            <FechaEditable dia={client.next_action_date} editable={puedeEditar} abierto={client.stage !== 'ganado' && client.stage !== 'perdido'} ahora={ctx.ahora} onGuardar={(d) => void ctx.patch({ next_action_date: d })} />
          </span>
        </Propiedad>
        <Propiedad icono={<Phone />} nombre="Teléfono">
          {telDeCita ? (
            <span className="flex items-center gap-2.5 px-2 text-[13.5px]">
              <a href={`tel:${k.phone}`} className="tabular-nums text-[var(--ls-t1)] hover:text-[var(--ls-acc)]">
                {k.phone}
              </a>
              <a href={`https://wa.me/${paraWhatsApp(k.phone ?? '')}`} target="_blank" rel="noopener noreferrer" className="text-[var(--ls-t4)] hover:text-[var(--ls-e-verde)]" title="WhatsApp">
                <MessageCircle className="h-4 w-4" />
              </a>
            </span>
          ) : (
            <TextoDeFicha valor={client.lead_phone} editable={puedeEditar} placeholder="+34…" onGuardar={(v) => ctx.commitText('lead_phone', v)} />
          )}
        </Propiedad>
        <Propiedad icono={<Mail />} nombre="Email">
          {emailDeCita ? (
            <a href={`mailto:${k.email}`} className="truncate px-2 text-[13.5px] text-[var(--ls-t1)] hover:text-[var(--ls-acc)]">
              {k.email}
            </a>
          ) : (
            <TextoDeFicha valor={client.lead_email} editable={puedeEditar} placeholder="hola@empresa.com" onGuardar={(v) => ctx.commitText('lead_email', v)} />
          )}
        </Propiedad>
        <Propiedad icono={<Building2 />} nombre="Empresa">
          {empresaDeCita ? <span className="truncate px-2 text-[13.5px] text-[var(--ls-t1)]">{k.company}</span> : <TextoDeFicha valor={client.lead_company} editable={puedeEditar} placeholder="Nombre de la empresa" onGuardar={(v) => ctx.commitText('lead_company', v)} />}
        </Propiedad>
        <Propiedad icono={<Globe2 />} nombre="País">
          <TextoDeFicha valor={client.country} editable={puedeEditar} placeholder="España, México…" onGuardar={(v) => ctx.commitText('country', v)} />
        </Propiedad>
        {ctx.puedeVerImportes && (
          <Propiedad icono={<Coins />} nombre="Set up / mes">
            <span className="flex items-center gap-1">
              <input
                key={`s-${client.setup_budget ?? ''}`}
                readOnly={!ctx.puedeImportes}
                defaultValue={client.setup_budget ?? ''}
                onBlur={(e) => e.target.value !== String(client.setup_budget ?? '') && ctx.commitNumber('setup_budget', e.target.value)}
                inputMode="decimal"
                placeholder="Set up €"
                className={`${ENTRADA} w-[130px] tabular-nums`}
              />
              <span className="text-[var(--ls-t4)]">·</span>
              <input
                key={`m-${client.maintenance_budget ?? ''}`}
                readOnly={!ctx.puedeImportes}
                defaultValue={client.maintenance_budget ?? ''}
                onBlur={(e) => e.target.value !== String(client.maintenance_budget ?? '') && ctx.commitNumber('maintenance_budget', e.target.value)}
                inputMode="decimal"
                placeholder="€/mes"
                className={`${ENTRADA} w-[130px] tabular-nums`}
              />
            </span>
          </Propiedad>
        )}
      </div>

      {/* ---------------- La propuesta que se mandó, a la vista ---------------- */}
      {ctx.esDireccion && propuesta && (
        <Seccion icono={<FileText />} titulo={propuesta.kind === 'propuesta' ? 'Propuesta enviada' : 'Último documento'} tono="var(--ls-e-rojo)">
          <VistaDeLaPropuesta doc={propuesta} etiqueta={etiquetaDoc(propuesta)} />
        </Seccion>
      )}

      {/* ---------------- La conversación ---------------- */}
      <Seccion icono={<MessageSquareText />} titulo="Comentarios" cuantos={comentarios.length} tono="var(--nt-azul-punto)">
        {ctx.cargando ? (
          <p className="flex items-center gap-1.5 text-[13px] text-[var(--ls-t4)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando…
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {comentarios.length === 0 && <p className="text-[13.5px] text-[var(--ls-t4)]">Todavía no hay comentarios. Apunta aquí cada llamada, cada WhatsApp y lo que te digan.</p>}
            {comentarios.map((i) => {
              const autor = i.author
              const nombre = autor?.full_name || autor?.email || 'Alguien'
              return (
                <div key={i.id} className="flex gap-3">
                  <span className="mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold text-white" style={{ backgroundColor: autor ? colorForAgent(autor.id, autor.calendar_color) : 'var(--ls-t4)' }}>
                    {iniciales(nombre)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                      <span className="font-semibold text-[var(--ls-t1)]">{nombre.split(' ')[0]}</span>
                      <span className="tabular-nums text-[var(--ls-t4)]">{conHora(i.occurred_at)}</span>
                      {i.kind !== 'nota' && <span className="rounded-full border border-[var(--ls-linea2)] px-2 text-[11.5px] text-[var(--ls-t3)]">{CRM_INTERACTION_LABELS[i.kind]}</span>}
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-[1.5] text-[var(--ls-t2)]">{i.body}</p>
                  </div>
                </div>
              )
            })}

            {puedeEditar && (
              <div className="flex gap-3">
                <span className="mt-[3px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold text-white" style={{ backgroundColor: colorForAgent(ctx.currentUser.id, ctx.team.find((p) => p.id === ctx.currentUser.id)?.calendar_color ?? null) }}>
                  {iniciales(ctx.currentUser.full_name || ctx.currentUser.email)}
                </span>
                <div className="min-w-0 flex-1 rounded-[12px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] focus-within:border-[var(--ls-acc-graf)]">
                  <textarea
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault()
                        void comentar()
                      }
                    }}
                    rows={texto.split('\n').length > 2 ? 4 : 2}
                    placeholder="Añade un comentario… (⌘/Ctrl + Intro para enviar)"
                    className="block w-full resize-none bg-transparent px-3 pt-2.5 text-[13.5px] leading-[1.5] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2">
                    {TIPOS_DE_COMENTARIO.map((t) => (
                      <button key={t} type="button" onClick={() => setTipo(t)} aria-pressed={tipo === t} className={`inline-flex h-[26px] items-center rounded-full border px-2.5 text-[12px] ${tipo === t ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-acc-suave)] text-[var(--ls-acc)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}>
                        {CRM_INTERACTION_LABELS[t]}
                      </button>
                    ))}
                    <span className="flex-1" />
                    <button type="button" disabled={!texto.trim() || enviando} onClick={() => void comentar()} className={`${BOTON.base} ${BOTON.primario} !h-8 !rounded-[9px] !px-3 !text-[13px]`}>
                      {enviando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Comentar
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Seccion>

      {/* ---------------- Reuniones de Meet ---------------- */}
      {!ctx.migracionFalta && (
        <Seccion icono={<Video />} titulo="Reuniones" cuantos={ctx.notas.length} tono="var(--nt-verde-punto)">
          {ctx.notas.length === 0 ? (
            <p className="text-[13.5px] text-[var(--ls-t4)]">{ctx.cargando ? 'Cargando…' : 'Sin reuniones de Meet enlazadas. Las notas de Gemini de sus llamadas aparecen aquí solas.'}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {ctx.notas.map((n) => (
                <button key={n.id} type="button" onClick={() => ctx.irA('reunion')} className="group rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-2.5 text-left hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)]">
                  <span className="flex items-center gap-2.5">
                    <Video className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[var(--ls-t1)]">{n.titulo}</span>
                    <span className="hidden shrink-0 text-[12.5px] tabular-nums text-[var(--ls-t4)] sm:inline">{n.fecha_reunion ? conHora(n.fecha_reunion) : ''}</span>
                    <span className="shrink-0 rounded-full px-2 py-[1px] text-[11.5px]" style={{ color: COLOR_ESTADO[ESTADO_DE_NOTA[n.estado].tono], background: `color-mix(in srgb, ${COLOR_ESTADO[ESTADO_DE_NOTA[n.estado].tono]} 13%, transparent)` }}>
                      {ESTADO_DE_NOTA[n.estado].texto}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)] group-hover:text-[var(--ls-t1)]" />
                  </span>
                  {n.resumen && <span className="mt-1.5 line-clamp-3 block text-[13px] leading-[1.5] text-[var(--ls-t3)]">{n.resumen}</span>}
                </button>
              ))}
            </div>
          )}
        </Seccion>
      )}

      {/* ---------------- Documentos ---------------- */}
      {ctx.esDireccion && (
        <Seccion
          icono={<Paperclip />}
          titulo="Documentos"
          cuantos={ctx.documentos.length}
          tono="var(--nt-morado-punto)"
          derecha={
            puedeEditar && (
              <span className="flex items-center gap-1.5">
                <select value={tipoDeDocumento} onChange={(e) => setTipoDeDocumento(e.target.value as CrmDocumentKind)} aria-label="Tipo de documento" className="h-8 rounded-[8px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-2 text-[12.5px] text-[var(--ls-t2)] outline-none">
                  {TIPOS_DE_DOCUMENTO.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={subiendo} onClick={() => entradaDeFichero.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--ls-linea2)] px-2.5 text-[12.5px] text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)] disabled:opacity-50">
                  {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Subir PDF
                </button>
                <input
                  ref={entradaDeFichero}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void subir(f)
                  }}
                />
              </span>
            )
          }
        >
          {ctx.cargando ? (
            <p className="flex items-center gap-1.5 text-[13px] text-[var(--ls-t4)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando…
            </p>
          ) : ctx.documentos.length === 0 ? (
            <p className="text-[13.5px] text-[var(--ls-t4)]">Sin documentos. Sube aquí la propuesta en PDF y se verá arriba.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {ctx.documentos.map((d) => (
                <a
                  key={d.id}
                  href={d.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-2.5 py-2 hover:bg-[var(--ls-sup2)]"
                  title={d.filename}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[color-mix(in_srgb,var(--ls-e-rojo)_14%,transparent)] text-[var(--ls-e-rojo)]">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium text-[var(--ls-t1)]">{d.filename}</span>
                    <span className="block text-[12px] text-[var(--ls-t4)]">
                      {etiquetaDoc(d)} · {soloDia(d.created_at)}
                      {d.file_size ? ` · ${tamano(d.file_size)}` : ''}
                    </span>
                  </span>
                </a>
              ))}
            </div>
          )}
        </Seccion>
      )}

      {/* Una ficha que vino de una cita puede volver a quedarse solo en la Agenda (y volver aquí con «Mover a CRM clientes») */}
      {client.appointment_id && puedeEditar && client.en_crm !== undefined && (
        <div className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <button type="button" onClick={() => void quitarDelCrm()} className="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-[12.5px] text-[var(--ls-t4)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-e-rojo)]">
            <EyeOff className="h-3.5 w-3.5" /> Quitar del CRM de clientes
          </button>
          <span className="text-[12px] text-[var(--ls-t4)]">No se borra nada: la cita sigue en la Agenda y se puede volver a mover.</span>
        </div>
      )}
    </div>
  )
}

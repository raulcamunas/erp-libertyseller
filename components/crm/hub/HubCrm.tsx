'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, CalendarCheck, CalendarRange, Check, Columns3, Handshake, MailSearch, Pencil, Plus, Search, Table2, Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/paginacion'
import { BOTON, CIFRAS, COLOR_ESTADO, INSIGNIA, TITULO } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import { toast } from 'sonner'
import { crmContact, type CrmClient, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import { type WorkHourEntry, type PayrollRate, ESTADOS_QUE_COBRAN } from '@/lib/types/payroll'
import { monthCostTotal } from '@/lib/payroll/cost'
import type { CalendarPerson } from '@/lib/types/appointments'
import type { UserProfile } from '@/lib/supabase/get-user-profile'
import type { EntradaDeFase } from '@/lib/crm/fases'
import type { AlcanceDelCrm } from '@/lib/crm/acceso'
import { agruparPorCliente, cifrasDelPipeline, ETIQUETA_CORTA, FILTRO_INICIAL, filtrarClientes, resumenDeFila, type NotaLigera } from '@/lib/crm/lista'
import {
  FASES_DEL_SEGUIMIENTO,
  FILTROS_DE_CITA,
  coincideConElFiltroDeCita,
  cuentaDeCerrados,
  cuentaDeCitas,
  ordenarCerrados,
  ordenarCitas,
  notaDeDescarte,
  PREFIJO_DE_DESCARTE,
  ordenarSeguimiento,
  pestanaDe,
  resumenDeContactos,
  type ContactoLigero,
  type FiltroDeCerrado,
  type FiltroDeCita,
} from '@/lib/crm/pestanas'
import { contarPorGrupo, enElGrupo, GRUPOS_DE_LA_TABLA, nombreDeLaFila, ordenarTabla, siguienteOrden, type ColumnaOrdenable, type DatosDeLaFila, type GrupoDeLaTabla, type OrdenDeLaTabla } from '@/lib/crm/tabla'
import { esTablaInexistente } from '@/lib/crm/migracion'
import { NewLeadDialog } from '../NewLeadDialog'
import { MonthBreakdown } from '../MonthBreakdown'
import { BandejaDeNotas } from './BandejaDeNotas'
import { CalendarioCrm } from './CalendarioCrm'
import { FichaHub } from './FichaHub'
import { SelectorDeMotivo, SinFilas } from './filas'
import { Boton } from './piezas'
import { TablaCrm } from './TablaCrm'
import { TableroCrm } from './TableroCrm'
import type { Pestana } from './tipos'
import { useEdicionRapida } from './useEdicionRapida'

/**
 * EL CRM DE CLIENTES, EL HUB.
 * ============================
 * ARRIBA, UNA BARRA DE TRES PESTAÑAS (Cita agendada · En seguimiento · Cerrado; lib/crm/pestanas.ts) que separa lo que hay que hacer con cada lead en cada momento: en Cita
 * agendada se decide si se sigue con él o se descarta; en En seguimiento se ve el proceso de cada uno hasta cerrarlo; en Cerrado están los ganados y los perdidos. A la izquierda,
 * la lista de la pestaña (con los botones de cada lead) y a la derecha la ficha entera: la línea de fases, las notas de Gemini desglosadas por la IA, la propuesta que se le va a
 * hacer, la actividad, los documentos y los datos.
 *
 * QUIÉN VE QUÉ lo dice `alcance` (lib/crm/acceso.ts): dirección y los managers ven todos los clientes, un comercial autónomo solo los suyos; mover un lead (seguir, descartar, avanzar,
 * cerrar, perder, reabrir) lo hacen los tres, y los importes, el responsable y el resultado de la cita solo dirección.
 *
 * Es la sucesora de ClientsCRM: conserva TODO lo de entonces —la lectura en vivo de las fichas, las horas y comisiones del equipo, el desglose del mes, el alta de un cliente a mano,
 * lo que ve cada rol— y le añade el historial de fases, las notas de reunión y el plan de propuesta (migración 258). Sin esa migración funciona igual, sin esas tres cosas.
 */

/** Cita que cobra (cualificada o semi-cualificada), con lo justo para calcular comisiones */
export interface CrmQualifiedAppointment {
  id: string
  comercial_id: string | null
  status: string
  start_time: string
}

export interface HubCrmProps {
  initialClients: CrmClientWithDetails[]
  team: CalendarPerson[]
  currentUser: UserProfile
  workHours: WorkHourEntry[]
  payrollRates: PayrollRate[]
  qualifiedAppointments: CrmQualifiedAppointment[]
  initialUsdEurRate: number
  /** Quién ve qué cliente y qué puede hacer con él (lib/crm/acceso.ts). La RLS de las migraciones 212 y 261 dice lo mismo: esto hace que la pantalla también */
  alcance: AlcanceDelCrm
  /** El historial de fases de todos los clientes, para los días en la fase de cada fila */
  historialesIniciales: Record<string, EntradaDeFase[]>
  /** Las notas de reunión, en ligero (sin contenido) */
  notasIniciales: NotaLigera[]
  /** Las tomas de contacto, en ligero (tipo y fecha, sin texto), para «último contacto» en En seguimiento */
  contactosIniciales: ContactoLigero[]
  /** Por cliente, la nota de descartar más reciente («Descartado: …»), para enseñar el motivo en Cerrado → Perdidos */
  motivosDeDescarte: Record<string, string>
  /** El servidor vio que la migración 258 no está lanzada */
  migracionFalta: boolean
  /** Si se llega con ?cliente=<id>, esa ficha abierta */
  clienteInicial: string | null
  /** Los documentos, en ligero (de qué cliente es cada uno), para la columna «Propuesta». Solo dirección; vacío para los demás */
  documentosIniciales: { id: string; client_id: string }[]
}

type Vista = 'tabla' | 'calendario' | 'tablero'

const VISTAS: ReadonlyArray<{ id: Vista; nombre: string; icono: React.ReactNode }> = [
  { id: 'tabla', nombre: 'Tabla', icono: <Table2 className="h-3.5 w-3.5" /> },
  { id: 'calendario', nombre: 'Calendario', icono: <CalendarRange className="h-3.5 w-3.5" /> },
  { id: 'tablero', nombre: 'Tablero', icono: <Columns3 className="h-3.5 w-3.5" /> },
]
const CLAVE_DE_VISTA = 'crm.vista'

const CLIENT_SELECT = `
  *,
  appointment:appointments!crm_clients_appointment_id_fkey(
    *,
    comercial:profiles!appointments_comercial_id_fkey(id, full_name, email, role, calendar_color),
    assigned_closer:profiles!appointments_assigned_closer_id_fkey(id, full_name, email, role, calendar_color)
  )
`

const euros = (n: number | null | undefined) => (n == null ? null : `${Number(n).toLocaleString('es-ES')} €`)
const dolares = (n: number) => `${Math.round(n).toLocaleString('es-ES')} $`
const pad = (n: number) => String(n).padStart(2, '0')

const SELECT_SENCILLO =
  'h-6 shrink-0 cursor-pointer rounded-[6px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-1.5 text-[11.5px] text-[var(--ls-t3)] outline-none hover:border-[var(--ls-linea2)]'

export function HubCrm({
  initialClients,
  team,
  currentUser,
  workHours,
  payrollRates,
  qualifiedAppointments,
  initialUsdEurRate,
  alcance,
  historialesIniciales,
  notasIniciales,
  contactosIniciales,
  motivosDeDescarte,
  migracionFalta,
  clienteInicial,
  documentosIniciales,
}: HubCrmProps) {
  const supabase = createClient()
  // Lo que cuesta el equipo, las notas de Gemini y el desglose del mes son de dirección; dar de alta, de dirección y del autónomo (para sí mismo)
  const puedeVerCosteEquipo = alcance.esDireccion
  const [clients, setClients] = useState<CrmClientWithDetails[]>(initialClients)
  const clienteDeInicio = clienteInicial ? (initialClients.find((c) => c.id === clienteInicial) ?? null) : null
  // Se abre con los ABIERTOS (lo que se trabaja); si se pidió un cliente cerrado, en Cerrados
  const [grupo, setGrupo] = useState<GrupoDeLaTabla>(() => (clienteDeInicio && pestanaDe(clienteDeInicio.stage) === 'cerrado' ? 'cerrado' : 'abiertos'))
  const [vista, setVista] = useState<Vista>('tabla')
  const [orden, setOrden] = useState<OrdenDeLaTabla | null>(null)
  // La ficha abierta al lado (el «peek» de Notion) y la pestaña con la que se abre
  const [selectedId, setSelectedId] = useState<string | null>(clienteDeInicio?.id ?? null)
  const [pestanaDeFicha, setPestanaDeFicha] = useState<Pestana>('seguimiento')
  const [documentos, setDocumentos] = useState(documentosIniciales)
  // El motivo con el que se perdió cada cliente (la nota «Descartado: …» más reciente)
  const [motivos, setMotivos] = useState(motivosDeDescarte)
  const [texto, setTexto] = useState('')
  const [responsable, setResponsable] = useState('todos')
  const [filtroCita, setFiltroCita] = useState<FiltroDeCita | 'otras'>('todas')
  const [filtroFase, setFiltroFase] = useState<CrmStage | 'todas'>('todas')
  const [soloVencidas, setSoloVencidas] = useState(false)
  const [filtroCerrado, setFiltroCerrado] = useState<FiltroDeCerrado>('ganados')
  const [showNewLead, setShowNewLead] = useState(false)
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [bandeja, setBandeja] = useState(false)
  const [historiales, setHistoriales] = useState(historialesIniciales)
  const [notas, setNotas] = useState(notasIniciales)
  const [contactos, setContactos] = useState(contactosIniciales)
  // La vista se recuerda en este navegador (tabla, calendario o tablero)
  useEffect(() => {
    const guardada = window.localStorage.getItem(CLAVE_DE_VISTA)
    if (guardada === 'tabla' || guardada === 'calendario' || guardada === 'tablero') setVista(guardada)
  }, [])
  const elegirVista = (v: Vista) => {
    setVista(v)
    window.localStorage.setItem(CLAVE_DE_VISTA, v)
  }

  // «Ahora» se refresca cada minuto: los días en la fase y las acciones vencidas no pueden quedarse en el momento de cargar la página
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  // Coste del equipo comercial: se recalcula solo cuando alguien apunta horas, se cualifica una cita o se cambia una tarifa
  const [hours, setHours] = useState<WorkHourEntry[]>(workHours)
  const [rates, setRates] = useState<PayrollRate[]>(payrollRates)
  const [qualified, setQualified] = useState(qualifiedAppointments)
  const [usdEur, setUsdEur] = useState(initialUsdEurRate)
  const [editingFx, setEditingFx] = useState(false)
  const [fxDraft, setFxDraft] = useState(String(initialUsdEurRate))

  const refrescarNotas = useCallback(async () => {
    if (migracionFalta) return
    const { data, error } = await supabase.from('crm_notas_reunion').select('id, client_id, estado, fecha_reunion, interes:analisis->interes->>nivel').neq('estado', 'ignorada')
    if (error) {
      if (!esTablaInexistente(error)) console.error('No se pudieron releer las notas de reunión:', error)
      return
    }
    setNotas((data ?? []) as unknown as NotaLigera[])
  }, [supabase, migracionFalta])

  // Dos personas pueden estar trabajando el pipeline a la vez: si una mueve un lead, la otra lo ve al momento. Lo del coste del equipo (horas, tarifas, citas cualificadas y el
  // cambio USD/EUR) solo lo escucha dirección, que es la única que lo enseña
  useEffect(() => {
    let canal = supabase
      .channel(`crm_clients_${currentUser.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_clients' }, async (payload) => {
        if (payload.eventType === 'DELETE') {
          const removed = payload.old as { id: string }
          setClients((prev) => prev.filter((c) => c.id !== removed.id))
          return
        }
        const row = payload.new as { id: string }
        const { data } = await supabase.from('crm_clients').select(CLIENT_SELECT).eq('id', row.id).single()
        if (!data) return
        const fresca = data as CrmClientWithDetails
        setClients((prev) => {
          const anterior = prev.find((c) => c.id === fresca.id)
          // Si la fase cambió (aquí o en otro navegador) el disparador de la base anota una fila de historial: se refleja igual en la lista
          if (anterior && anterior.stage !== fresca.stage && !migracionFalta) {
            setHistoriales((h) => ({ ...h, [fresca.id]: [...(h[fresca.id] ?? []), { etapa: fresca.stage, desde: new Date().toISOString(), origen: 'manual' }] }))
          }
          return anterior ? prev.map((c) => (c.id === fresca.id ? fresca : c)) : [fresca, ...prev]
        })
      })
      // Una toma de contacto nueva (de esta pantalla o de otra) actualiza el «último contacto» de la lista
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'crm_interactions' }, (payload) => {
        const fila = payload.new as ContactoLigero & { body?: string | null }
        // Un descarte (desde la ficha o desde otra pantalla) trae su motivo
        if (fila?.client_id && fila.kind === 'nota' && fila.body?.startsWith(PREFIJO_DE_DESCARTE)) {
          const cuerpo = fila.body
          setMotivos((prev) => ({ ...prev, [fila.client_id]: cuerpo }))
        }
        if (fila?.client_id && fila.kind && fila.occurred_at) setContactos((prev) => (prev.some((x) => x.client_id === fila.client_id && x.kind === fila.kind && x.occurred_at === fila.occurred_at) ? prev : [...prev, { client_id: fila.client_id, kind: fila.kind, occurred_at: fila.occurred_at }]))
      })
    if (alcance.esDireccion) {
      canal = canal
        // Un PDF subido (aquí o en otra pantalla) o borrado cambia la columna «Propuesta»
        .on('postgres_changes', { event: '*', schema: 'public', table: 'crm_documents' }, (payload) => {
          if (payload.eventType === 'DELETE') {
            const old = payload.old as { id: string }
            setDocumentos((prev) => prev.filter((d) => d.id !== old.id))
            return
          }
          const row = payload.new as { id: string; client_id: string }
          if (row?.id && row.client_id) setDocumentos((prev) => (prev.some((d) => d.id === row.id) ? prev : [...prev, { id: row.id, client_id: row.client_id }]))
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'work_hours' }, (payload) => {
          if (payload.eventType === 'DELETE') {
            const old = payload.old as { id: string }
            setHours((prev) => prev.filter((h) => h.id !== old.id))
            return
          }
          const row = payload.new as WorkHourEntry
          setHours((prev) => (prev.some((h) => h.id === row.id) ? prev.map((h) => (h.id === row.id ? row : h)) : [...prev, row]))
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payroll_rates' }, (payload) => {
          if (payload.eventType === 'DELETE') {
            const old = payload.old as { id: string }
            setRates((prev) => prev.filter((r) => r.id !== old.id))
            return
          }
          const row = payload.new as PayrollRate
          setRates((prev) => (prev.some((r) => r.id === row.id) ? prev.map((r) => (r.id === row.id ? row : r)) : [...prev, row]))
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, async () => {
          // PAGINADA. PostgREST corta a 1000 filas y NO da error: devuelve menos y se queda tan ancho. Con esta lista se calcula lo que cuesta el equipo comercial, y una
          // cita cualificada que cayera fuera del corte dejaría de contar sin que apareciera ningún aviso.
          try {
            const filas = await fetchAll<CrmQualifiedAppointment>((desde, hasta) =>
              supabase.from('appointments').select('id, comercial_id, status, start_time').in('status', [...ESTADOS_QUE_COBRAN]).eq('is_external', false).order('id', { ascending: true }).range(desde, hasta)
            )
            setQualified(filas)
          } catch (error) {
            console.error('No se pudieron releer las citas cualificadas:', error)
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (payload) => {
          const row = payload.new as { key: string; value: number }
          if (row?.key === 'usd_eur_rate') setUsdEur(Number(row.value))
        })
    }
    canal.subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [supabase, currentUser.id, migracionFalta, alcance.esDireccion])

  async function saveFxRate() {
    const parsed = Number(fxDraft.replace(',', '.'))
    if (Number.isNaN(parsed) || parsed <= 0) {
      setFxDraft(String(usdEur))
      setEditingFx(false)
      return
    }
    setUsdEur(parsed)
    setEditingFx(false)
    const { error } = await supabase.from('app_settings').upsert({ key: 'usd_eur_rate', value: parsed }, { onConflict: 'key' })
    if (error) console.error('Error guardando el cambio USD/EUR:', error)
  }

  // ---------- lo que se ve de cada cliente ----------
  const notasPorCliente = useMemo(() => agruparPorCliente(notas), [notas])
  const resumenes = useMemo(() => new Map(clients.map((c) => [c.id, resumenDeFila(c, historiales[c.id], notasPorCliente[c.id], ahora)])), [clients, historiales, notasPorCliente, ahora])
  const cifras = useMemo(() => cifrasDelPipeline(clients, historiales, resumenes), [clients, historiales, resumenes])
  const contactosPorCliente = useMemo(() => resumenDeContactos(contactos), [contactos])

  // La búsqueda y el responsable valen para todos los grupos: los números de los grupos son los de lo que se está buscando
  const base = useMemo(() => filtrarClientes(clients, { ...FILTRO_INICIAL, texto, responsable }, resumenes), [clients, texto, responsable, resumenes])
  const porGrupo = useMemo(() => contarPorGrupo(base), [base])
  const delGrupo = useMemo(() => base.filter((c) => enElGrupo(c.stage, grupo)), [base, grupo])

  const cuentaCitas = useMemo(() => cuentaDeCitas(delGrupo, ahora), [delGrupo, ahora])
  const cuentaCerrados = useMemo(() => cuentaDeCerrados(delGrupo), [delGrupo])
  const vencidas = useMemo(() => delGrupo.filter((c) => resumenes.get(c.id)?.accion?.estado === 'vencida').length, [delGrupo, resumenes])

  // Lo que la tabla sabe de cada fila además de la ficha: cuántos documentos y reuniones tiene, la última actividad y el nombre del responsable
  const datosDeFila = useMemo<DatosDeLaFila>(() => {
    const docs = new Map<string, number>()
    for (const d of documentos) docs.set(d.client_id, (docs.get(d.client_id) ?? 0) + 1)
    const reus = new Map<string, number>()
    for (const n of notas) if (n.client_id) reus.set(n.client_id, (reus.get(n.client_id) ?? 0) + 1)
    const ultimo = new Map<string, string>()
    for (const k of contactos) {
      const prev = ultimo.get(k.client_id)
      if (!prev || Date.parse(k.occurred_at) > Date.parse(prev)) ultimo.set(k.client_id, k.occurred_at)
    }
    const nombres = new Map(team.map((p) => [p.id, p.full_name || p.email || '']))
    return { documentos: docs, reuniones: reus, ultimoContacto: ultimo, nombres }
  }, [documentos, notas, contactos, team])

  const filasVisibles = useMemo(() => {
    const filtradas = delGrupo.filter((c) => {
      if (grupo === 'cita' && !coincideConElFiltroDeCita(c, filtroCita, ahora)) return false
      if (grupo === 'seguimiento' && filtroFase !== 'todas' && c.stage !== filtroFase) return false
      if (grupo === 'cerrado' && c.stage !== (filtroCerrado === 'ganados' ? 'ganado' : 'perdido')) return false
      if (soloVencidas && resumenes.get(c.id)?.accion?.estado !== 'vencida') return false
      return true
    })
    if (orden) return ordenarTabla(filtradas, orden, datosDeFila)
    // El orden de siempre de cada grupo: la cita más próxima, la acción más urgente, el último cierre; y en Abiertos y Todos, por fecha del próximo paso
    if (grupo === 'cita') return ordenarCitas(filtradas, ahora)
    if (grupo === 'seguimiento') return ordenarSeguimiento(filtradas, 'accion', contactosPorCliente, ahora)
    if (grupo === 'cerrado') return ordenarCerrados(filtradas, filtroCerrado)
    return ordenarTabla(filtradas, { columna: 'fecha', sentido: 'asc' }, datosDeFila)
  }, [delGrupo, grupo, filtroCita, filtroFase, filtroCerrado, soloVencidas, resumenes, orden, datosDeFila, contactosPorCliente, ahora])

  const selected = clients.find((c) => c.id === selectedId) ?? null
  const clientesLigeros = useMemo(() => clients.map((c) => ({ id: c.id, nombre: crmContact(c).name?.trim() || 'Sin nombre', empresa: crmContact(c).company?.trim() || null })), [clients])
  const sinCliente = notas.filter((n) => n.estado === 'sin_cita').length

  const stats = useMemo(() => {
    const won = clients.filter((c) => c.stage === 'ganado')
    // Facturación del mes: el set up se cobra una sola vez, el mes que se cierra el cliente; el mantenimiento se cobra todos los meses mientras siga siendo cliente
    const now = toMadrid(new Date())
    const setupsThisMonth = won.reduce((sum, c) => {
      if (!c.closed_at) return sum
      const closed = toMadrid(c.closed_at)
      return closed.getFullYear() === now.getFullYear() && closed.getMonth() === now.getMonth() ? sum + (Number(c.setup_budget) || 0) : sum
    }, 0)
    const mrr = won.reduce((sum, c) => sum + (Number(c.maintenance_budget) || 0), 0)
    return { setupsThisMonth, mrr }
  }, [clients])

  // Lo que cuesta el equipo comercial este mes: horas × precio/hora más citas cualificadas × comisión (el mismo motor que el desglose y que el módulo de empleados)
  const teamCost = useMemo(() => {
    const now = toMadrid(new Date())
    const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
    const c = monthCostTotal({ month, hours, rates, qualified })
    return { salaries: c.salary, commissions: c.commissions, total: c.total }
  }, [hours, rates, qualified])
  const costInEuros = teamCost.total * usdEur
  const profitable = stats.setupsThisMonth + stats.mrr >= costInEuros

  /**
   * UNA FICHA HA CAMBIADO. `origen` dice quién la movió: la FICHA abierta (si cambia de fase, la pantalla la sigue a su pestaña nueva: no se queda mirando una ficha que ya no está
   * en la lista) o un botón de la LISTA (la pantalla pasa a la siguiente de la lista: lo normal cuando se está decidiendo una por una).
   */
  const handlePatched = useCallback(
    (id: string, patch: Partial<CrmClientWithDetails>) => {
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
      if (patch.stage && !migracionFalta) {
        setHistoriales((h) => ({ ...h, [id]: [...(h[id] ?? []), { etapa: patch.stage as CrmStage, desde: new Date().toISOString(), origen: 'manual' }] }))
      }
    },
    [migracionFalta]
  )

  const { guardar: guardarSinMotivo } = useEdicionRapida(handlePatched)

  // PERDER UN LEAD DESDE LA TABLA O EL TABLERO PIDE EL MOTIVO (opcional), como antes en la lista: se apunta como nota «Descartado: …» y es lo que se enseña en Perdidos
  const [porDescartar, setPorDescartar] = useState<CrmClientWithDetails | null>(null)
  const guardar = useCallback(
    async (c: CrmClientWithDetails, campos: Partial<CrmClient>): Promise<boolean> => {
      if (campos.stage === 'perdido' && c.stage !== 'perdido') {
        setPorDescartar(c)
        return false
      }
      return guardarSinMotivo(c, campos)
    },
    [guardarSinMotivo]
  )
  async function descartar(c: CrmClientWithDetails, motivo: string | null, detalle?: string) {
    setPorDescartar(null)
    if (!(await guardarSinMotivo(c, { stage: 'perdido' }))) return
    const cuerpo = notaDeDescarte(motivo, detalle)
    if (!cuerpo) return
    const { error } = await supabase.from('crm_interactions').insert({ client_id: c.id, author_id: currentUser.id, kind: 'nota', body: cuerpo })
    if (error) toast.warning('Se ha descartado, pero no se ha podido apuntar el motivo.')
    else setMotivos((prev) => ({ ...prev, [c.id]: cuerpo }))
  }

  function elegirGrupo(g: GrupoDeLaTabla) {
    setGrupo(g)
    setSoloVencidas(false)
    setOrden(null)
  }

  const abrir = useCallback((id: string, p: Pestana = 'seguimiento') => {
    setPestanaDeFicha(p)
    setSelectedId(id)
  }, [])
  const cerrarFicha = useCallback(() => setSelectedId(null), [])

  // Escape cierra la ficha (si no se está escribiendo en un campo)
  useEffect(() => {
    if (!selectedId) return
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      setSelectedId(null)
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [selectedId])

  const chip = (activo: boolean) => `${BOTON.chip} ${activo ? BOTON.chipEncendido : ''}`
  const contador = (n: number) => <span className="tabular-nums text-[var(--ls-t4)]">{n}</span>

  const sinNada = (
    <SinFilas icono={grupo === 'cita' ? <CalendarCheck /> : grupo === 'cerrado' ? <Trophy /> : <Handshake />}>
      {clients.length === 0
        ? alcance.veTodos
          ? 'Todavía no hay leads. En cuanto se agende una cita aparecerá aquí automáticamente.'
          : 'Todavía no llevas ningún cliente. Cuando des de alta uno, o se te asigne uno, aparecerá aquí.'
        : base.length === 0
          ? 'Ningún cliente coincide con la búsqueda.'
          : grupo === 'cita'
            ? 'No hay leads con la cita agendada. Los que se agenden aparecen aquí solos.'
            : grupo === 'seguimiento'
              ? 'No hay leads en seguimiento.'
              : grupo === 'cerrado'
                ? filtroCerrado === 'ganados'
                  ? 'Todavía no hay clientes cerrados.'
                  : 'No hay leads perdidos ni descartados.'
                : 'Nada en este grupo.'}
    </SinFilas>
  )

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-2">
      {/* ---------------- Título y acciones ---------------- */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className={TITULO.pantalla}>CRM de clientes</h1>
          <p className={`${TITULO.entradilla} hidden sm:block`}>
            {alcance.veTodos ? 'Cada lead en su momento: la cita agendada, el seguimiento y el cierre, con su ficha, lo hablado en la reunión, la propuesta y los documentos.' : 'Tus clientes: lo que has agendado, lo que sigues trabajando y lo que ya has cerrado. Solo ves los tuyos.'}
          </p>
        </div>
        {alcance.puedeVerLoDeDireccion && !migracionFalta && (
          <Boton onClick={() => setBandeja(true)} alto icono={<MailSearch />} titulo="Notas de las reuniones: las que no se han podido enlazar con un cliente y la sincronización con Gmail">
            Notas de reunión
            {sinCliente > 0 && <span className={INSIGNIA.contador}>{sinCliente}</span>}
          </Boton>
        )}
        {puedeVerCosteEquipo && (
          <Boton onClick={() => setShowBreakdown(true)} alto icono={<BarChart3 />}>
            Desglose mes
          </Boton>
        )}
        {/* Dar de alta un cliente: dirección (con cualquier responsable) y el comercial autónomo (solo a su nombre). La RLS de la 261 lo dice igual */}
        {alcance.puedeAlta && (
          <Boton tono="primario" alto onClick={() => setShowNewLead(true)} icono={<Plus />}>
            Nuevo cliente
          </Boton>
        )}
      </div>

      {/* ---------------- Grupos, vistas, responsable y búsqueda ---------------- */}
      <div className="flex shrink-0 flex-wrap items-center gap-[6px]">
        <div className="flex items-center gap-[3px] overflow-x-auto rounded-[8px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-[3px]" role="tablist" aria-label="Grupo">
          {GRUPOS_DE_LA_TABLA.map((g) => {
            const activo = grupo === g.id
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => elegirGrupo(g.id)}
                className={`inline-flex h-[24px] items-center gap-1.5 whitespace-nowrap rounded-[6px] px-2.5 text-[12px] font-medium ${activo ? 'bg-[var(--ls-sup3)] text-[var(--ls-t1)] shadow-[inset_0_0_0_1px_var(--ls-linea2)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}
              >
                {g.nombre}
                <span className="tabular-nums text-[var(--ls-t4)]">{porGrupo[g.id]}</span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-[3px] rounded-[8px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-[3px]" role="tablist" aria-label="Vista">
          {VISTAS.map((v) => {
            const activa = vista === v.id
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={activa}
                onClick={() => elegirVista(v.id)}
                title={v.nombre}
                className={`inline-flex h-[24px] items-center gap-1.5 rounded-[6px] px-2 text-[12px] font-medium ${activa ? 'bg-[var(--ls-sup3)] text-[var(--ls-t1)] shadow-[inset_0_0_0_1px_var(--ls-linea2)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}
              >
                {v.icono}
                <span className="hidden sm:inline">{v.nombre}</span>
              </button>
            )
          })}
        </div>
        <span className="flex-1" />
        {alcance.veTodos && (
          <select value={responsable} onChange={(e) => setResponsable(e.target.value)} className={`${SELECT_SENCILLO} !h-[30px] !rounded-[8px] !px-2 !text-[12px]`} aria-label="Responsable">
            <option value="todos">Todos los responsables</option>
            <option value="sin">Sin asignar</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name || p.email}
              </option>
            ))}
          </select>
        )}
        <div className="relative w-[230px] max-w-full shrink">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ls-t4)]" />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar cliente, empresa, email…"
            aria-label="Buscar"
            className="h-[30px] w-full rounded-[8px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-8 pr-2 text-[12.5px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] hover:border-[var(--ls-linea2)] focus:border-[var(--ls-acc-graf)] focus:shadow-[inset_0_0_0_1px_var(--ls-acc-graf)]"
          />
        </div>
      </div>

      {/* ---------------- Cifras del embudo ---------------- */}
      <div className="shrink-0 overflow-x-auto">
        <div className={`${CIFRAS.tira} w-max min-w-full`}>
          <div className={CIFRAS.celda}>
            <span className={CIFRAS.valor}>{cifras.total}</span>
            <span className={CIFRAS.rotulo}>clientes</span>
          </div>
          <div className={CIFRAS.celda}>
            <span className={CIFRAS.valor}>{cifras.abiertos}</span>
            <span className={CIFRAS.rotulo}>abiertos</span>
          </div>
          <div className={CIFRAS.celda}>
            <span className={CIFRAS.valor}>{cifras.ganados}</span>
            <span className={CIFRAS.rotulo}>cerrados{cifras.conversion !== null ? ` · ${Math.round(cifras.conversion * 100)} % de los decididos` : ''}</span>
          </div>
          {cifras.cicloMedio !== null && (
            <div className={CIFRAS.celda} title="Días medios desde el primer contacto hasta el cierre, de los clientes cerrados con fechas exactas">
              <span className={CIFRAS.valor}>{cifras.cicloMedio} d</span>
              <span className={CIFRAS.rotulo}>de media hasta cerrar</span>
            </div>
          )}
          <div className={CIFRAS.celda}>
            <span className={`${CIFRAS.valor} ${cifras.accionesVencidas > 0 ? CIFRAS.urgente : ''}`}>{cifras.accionesVencidas}</span>
            <span className={CIFRAS.rotulo}>{cifras.accionesVencidas === 1 ? 'acción vencida' : 'acciones vencidas'}</span>
          </div>
          {/* Los importes: dirección y los managers los ven; el comercial autónomo no */}
          {alcance.puedeVerImportes && (
            <div className={CIFRAS.celda} title="El set up se cobra el mes que se cierra el cliente; el mantenimiento, todos los meses">
              <span className={CIFRAS.valor}>{euros(stats.setupsThisMonth) ?? '0 €'}</span>
              <span className={CIFRAS.rotulo}>de set up este mes · {euros(stats.mrr) ?? '0 €'}/mes de mantenimiento</span>
            </div>
          )}
          {/* El coste del equipo comercial es sueldo de empleados: SOLO DIRECCIÓN */}
          {puedeVerCosteEquipo && (
            <div className={CIFRAS.celda} title={`Salarios ${dolares(teamCost.salaries)} + comisiones ${dolares(teamCost.commissions)}`}>
              <span className={CIFRAS.valor} style={{ color: profitable ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo }}>
                {dolares(teamCost.total)}
              </span>
              <span className={CIFRAS.rotulo}>coste comerciales</span>
              {editingFx ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    value={fxDraft}
                    onChange={(e) => setFxDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void saveFxRate()
                      if (e.key === 'Escape') {
                        setFxDraft(String(usdEur))
                        setEditingFx(false)
                      }
                    }}
                    autoFocus
                    inputMode="decimal"
                    className="h-5 w-12 rounded-[4px] border border-[var(--ls-acc-graf)] bg-[var(--ls-sup2)] px-1 text-[11px] text-[var(--ls-t1)] outline-none"
                  />
                  <button type="button" onClick={() => void saveFxRate()} className={BOTON.icono}>
                    <Check className="h-3 w-3" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFxDraft(String(usdEur))
                    setEditingFx(true)
                  }}
                  className="group inline-flex items-center gap-1 text-[11px] text-[var(--ls-t4)] hover:text-[var(--ls-t1)]"
                  title="Cambiar el tipo de cambio USD → EUR"
                >
                  ≈ {euros(Math.round(costInEuros))}
                  <Pencil className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ---------------- Los filtros del grupo ---------------- */}
      {(grupo === 'cita' || grupo === 'seguimiento' || grupo === 'cerrado' || vencidas > 0 || orden) && (
        <div className="flex shrink-0 items-center gap-[6px] overflow-x-auto pb-px lg:flex-wrap lg:overflow-visible">
          {grupo === 'cita' &&
            FILTROS_DE_CITA.filter((f) => f.id === 'todas' || f.id === filtroCita || cuentaCitas[f.id] > 0).map((f) => (
              <button key={f.id} type="button" onClick={() => setFiltroCita(f.id)} className={chip(filtroCita === f.id)}>
                {f.nombre} {contador(cuentaCitas[f.id])}
              </button>
            ))}
          {grupo === 'seguimiento' && (
            <>
              <button type="button" onClick={() => setFiltroFase('todas')} className={chip(filtroFase === 'todas')}>
                Todos {contador(delGrupo.length)}
              </button>
              {FASES_DEL_SEGUIMIENTO.map((f) => (
                <button key={f} type="button" onClick={() => setFiltroFase(filtroFase === f ? 'todas' : f)} className={chip(filtroFase === f)}>
                  {ETIQUETA_CORTA[f]} {contador(delGrupo.filter((c) => c.stage === f).length)}
                </button>
              ))}
            </>
          )}
          {grupo === 'cerrado' && (
            <>
              <button type="button" onClick={() => setFiltroCerrado('ganados')} className={chip(filtroCerrado === 'ganados')}>
                Ganados {contador(cuentaCerrados.ganados)}
              </button>
              <button type="button" onClick={() => setFiltroCerrado('perdidos')} className={chip(filtroCerrado === 'perdidos')}>
                Perdidos y descartados {contador(cuentaCerrados.perdidos)}
              </button>
            </>
          )}
          {vencidas > 0 && grupo !== 'cerrado' && (
            <>
              {(grupo === 'cita' || grupo === 'seguimiento') && <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-[var(--ls-linea2)]" />}
              <button type="button" onClick={() => setSoloVencidas((v) => !v)} className={chip(soloVencidas)}>
                Próximo paso vencido <span className="tabular-nums text-[var(--ls-acc)]">{vencidas}</span>
              </button>
            </>
          )}
          <span className="flex-1" />
          {orden && vista === 'tabla' && (
            <button type="button" onClick={() => setOrden(null)} className={`${BOTON.chip} text-[var(--ls-t4)]`}>
              Quitar el orden
            </button>
          )}
        </div>
      )}

      {/* ---------------- La tabla, el calendario o el tablero ---------------- */}
      <div className="flex min-h-0 flex-1 flex-col">
        {vista === 'tabla' && (
          <TablaCrm
            filas={filasVisibles}
            alcance={alcance}
            team={team}
            orden={orden}
            onOrden={(col: ColumnaOrdenable) => setOrden((o) => siguienteOrden(o, col))}
            documentos={datosDeFila.documentos}
            reuniones={datosDeFila.reuniones}
            ultimoContacto={datosDeFila.ultimoContacto}
            seleccionado={selectedId}
            onAbrir={abrir}
            onGuardar={guardar}
            ahora={ahora}
            onNuevo={alcance.puedeAlta ? () => setShowNewLead(true) : null}
            vacio={sinNada}
            motivos={motivos}
          />
        )}
        {vista === 'calendario' && <CalendarioCrm clientes={filasVisibles} puedeMover={alcance.puedeMover} onAbrir={(id) => abrir(id)} onGuardar={guardar} />}
        {vista === 'tablero' && (
          <TableroCrm
            clientes={filasVisibles}
            grupo={grupo}
            team={team}
            puedeMover={alcance.puedeMover}
            documentos={datosDeFila.documentos}
            reuniones={datosDeFila.reuniones}
            ahora={ahora}
            onAbrir={(id) => abrir(id)}
            onGuardar={guardar}
          />
        )}
        <p className="shrink-0 px-1 pt-1 text-[11px] tabular-nums text-[var(--ls-t4)]">
          {filasVisibles.length === 1 ? '1 cliente' : `${filasVisibles.length} clientes`}
          {vista === 'tabla' && ' · clic en una cabecera para ordenar · clic en una fila para abrir su ficha'}
          {vista === 'calendario' && alcance.puedeMover && ' · arrastra un próximo paso a otro día para cambiar su fecha'}
          {vista === 'tablero' && alcance.puedeMover && ' · arrastra una tarjeta a otra columna para cambiar su estado'}
        </p>
      </div>

      {/* ---------------- El motivo de perder un lead (desde la tabla o el tablero) ---------------- */}
      {porDescartar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setPorDescartar(null)} role="dialog" aria-label="Motivo del descarte">
          <div className="w-[min(460px,100%)] rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-[13px] font-semibold text-[var(--ls-t1)]">Pasar «{nombreDeLaFila(porDescartar).titulo}» a perdido</p>
            <SelectorDeMotivo onCancelar={() => setPorDescartar(null)} onElegir={(m, d) => void descartar(porDescartar, m, d)} />
          </div>
        </div>
      )}

      {/* ---------------- La ficha, al lado (como la vista lateral de Notion) ---------------- */}
      <AnimatePresence>
        {selected && (
          <motion.aside
            key="ficha"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute inset-y-0 right-0 z-30 flex w-full flex-col overflow-hidden border-l border-[var(--ls-linea2)] bg-[var(--ls-sup)] shadow-[-18px_0_40px_-12px_rgba(0,0,0,0.45)] lg:w-[min(780px,64%)] lg:rounded-l-[8px]"
            aria-label="Ficha del cliente"
          >
            <FichaHub
              key={selected.id}
              client={selected}
              team={team}
              currentUser={currentUser}
              onPatched={(patch) => handlePatched(selected.id, patch)}
              alcance={alcance}
              historialInicial={historiales[selected.id] ?? []}
              migracionFaltaInicial={migracionFalta}
              clientes={clientesLigeros}
              onNotasCambiadas={refrescarNotas}
              pestanaInicial={pestanaDeFicha}
              onCerrar={cerrarFicha}
              onDocumentos={(lista) => setDocumentos((prev) => [...prev.filter((d) => d.client_id !== selected.id), ...lista.map((d) => ({ id: d.id, client_id: d.client_id }))])}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>{showBreakdown && <MonthBreakdown clients={clients} team={team} hours={hours} rates={rates} qualified={qualified} usdEur={usdEur} onClose={() => setShowBreakdown(false)} />}</AnimatePresence>

      <AnimatePresence>
        {showNewLead && (
          <NewLeadDialog
            team={team}
            // Quien no es dirección solo da de alta clientes a su nombre (la RLS de la 261 lo exige): no se le ofrece elegir responsable
            propietarioFijo={alcance.esDireccion ? undefined : { id: currentUser.id, nombre: currentUser.full_name || currentUser.email || 'Tú' }}
            onClose={() => setShowNewLead(false)}
            onCreated={(created) => {
              setClients((prev) => (prev.some((c) => c.id === created.id) ? prev : [created, ...prev]))
              abrir(created.id)
              setGrupo(pestanaDe(created.stage) === 'cerrado' ? 'cerrado' : 'abiertos')
              setTexto('')
              setResponsable('todos')
              setFiltroCita('todas')
              setFiltroFase('todas')
            }}
          />
        )}
      </AnimatePresence>

      {alcance.puedeVerLoDeDireccion && <BandejaDeNotas abierta={bandeja} onCerrar={() => setBandeja(false)} clientes={clientesLigeros} onCambio={() => void refrescarNotas()} />}
    </div>
  )
}

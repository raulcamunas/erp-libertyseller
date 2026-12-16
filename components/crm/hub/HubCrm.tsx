'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { ArrowUpDown, BarChart3, CalendarRange, Check, ChevronDown, Columns3, Handshake, MailSearch, Palette, Pencil, Plus, Rows3, Search, Table2, Trophy, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/paginacion'
import { BOTON, INSIGNIA } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import { toast } from 'sonner'
import { crmContact, type CrmClient, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import { type WorkHourEntry, type PayrollRate, ESTADOS_QUE_COBRAN } from '@/lib/types/payroll'
import { monthCostTotal } from '@/lib/payroll/cost'
import type { CalendarPerson } from '@/lib/types/appointments'
import type { UserProfile } from '@/lib/supabase/get-user-profile'
import type { EntradaDeFase } from '@/lib/crm/fases'
import type { AlcanceDelCrm } from '@/lib/crm/acceso'
import { agruparPorCliente, cifrasDelPipeline, FILTRO_INICIAL, filtrarClientes, resumenDeFila, type NotaLigera } from '@/lib/crm/lista'
import {
  cuentaDeCerrados,
  ordenarCerrados,
  notaDeDescarte,
  PREFIJO_DE_DESCARTE,
  pestanaDe,
  type ContactoLigero,
  type FiltroDeCerrado,
} from '@/lib/crm/pestanas'
import { contarPorGrupo, enElGrupo, ESTADO_EN_LA_TABLA, FASES_ABIERTAS, GRUPOS_DE_LA_TABLA, moverFila, nombreDeLaFila, ordenarAMano, ordenarTabla, siguienteOrden, type ColumnaOrdenable, type DatosDeLaFila, type GrupoDeLaTabla, type OrdenDeLaTabla } from '@/lib/crm/tabla'
import { esTablaInexistente } from '@/lib/crm/migracion'
import { fondoAnimadoId, fondoCss } from '@/lib/tareas-clientes/colores'
import type { Portada } from '@/lib/tareas-clientes/tipos'
import { estiloDePortada, FondoAnimado, fondoNecesitaCortina, SelectorDePortada } from '@/components/tareas-clientes/Portada'
import { NewLeadDialog } from '../NewLeadDialog'
import { MonthBreakdown } from '../MonthBreakdown'
import { BandejaDeNotas } from './BandejaDeNotas'
import { CalendarioCrm } from './CalendarioCrm'
import { FichaHub } from './FichaHub'
import { SelectorDeMotivo, SinFilas } from './filas'
import { Boton } from './piezas'
import { MenuDeColumnas, OpcionesDePersona, TablaCrm } from './TablaCrm'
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
  /** Los documentos, en ligero (de qué cliente es cada uno y su nombre), para la columna «Propuesta». Solo dirección; vacío para los demás */
  documentosIniciales: { id: string; client_id: string; filename?: string | null }[]
  /** Dirección (Raúl y Mario): pueden llevar un cliente («Persona») aunque no sean comerciales */
  direccion: CalendarPerson[]
}

type Vista = 'tabla' | 'calendario' | 'tablero'

const VISTAS: ReadonlyArray<{ id: Vista; nombre: string; icono: React.ReactNode }> = [
  { id: 'tabla', nombre: 'Tabla', icono: <Table2 className="h-4 w-4" strokeWidth={1.7} /> },
  { id: 'calendario', nombre: 'Calendario', icono: <CalendarRange className="h-4 w-4" strokeWidth={1.7} /> },
  { id: 'tablero', nombre: 'Tablero', icono: <Columns3 className="h-4 w-4" strokeWidth={1.7} /> },
]
const CLAVE_DE_VISTA = 'crm.vista'
const CLAVE_DE_AGRUPAR = 'crm.agrupar'
const CLAVE_DE_COLUMNAS = 'crm.columnasOcultas'
/** El fondo de la pantalla del CRM (los mismos colores, degradados, dibujos y efectos que Tareas de Clientes), recordado en este navegador */
const CLAVE_DE_FONDO = 'crm.fondo'

/* Los botones y las pastillas de la barra, como los de Notion: sin caja hasta que se pasa por encima */
const BOTON_SUAVE = 'inline-flex h-[28px] shrink-0 items-center gap-1.5 rounded-[6px] px-2 text-[13px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]'
const BOTON_ICONO = 'inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]'
const pildora = (activa: boolean) =>
  `inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12.5px] ${activa ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-acc-suave)] text-[var(--ls-acc)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup)] hover:text-[var(--ls-t1)]'}`

/** Un filtro de Notion: «Estado: Propuesta enviada ▾», con el desplegable nativo encima */
function SelectorEnPildora({ etiqueta, value, onChange, activo, children }: { etiqueta: string; value: string; onChange: (v: string) => void; activo: boolean; children: React.ReactNode }) {
  return (
    <label className={`${pildora(activo)} relative cursor-pointer pr-2`}>
      <span className="opacity-75">{etiqueta}:</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[170px] cursor-pointer appearance-none truncate bg-transparent pr-3.5 font-medium outline-none [&>optgroup]:bg-[var(--ls-sup)] [&>option]:bg-[var(--ls-sup)] [&_option]:text-[var(--ls-t1)]">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 opacity-70" />
    </label>
  )
}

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
  direccion,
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
  // Agrupar por estado (el «Agrupar» de Notion), recordado en este navegador; de entrada, en lista como el LEADS de Notion
  const [agrupar, setAgrupar] = useState(false)
  useEffect(() => {
    if (window.localStorage.getItem(CLAVE_DE_AGRUPAR) === '1') setAgrupar(true)
  }, [])
  const elegirAgrupar = (a: boolean) => {
    setAgrupar(a)
    window.localStorage.setItem(CLAVE_DE_AGRUPAR, a ? '1' : '0')
  }
  const [buscando, setBuscando] = useState(false)
  // Las columnas quitadas con «Propiedades», recordadas en este navegador
  const [ocultas, setOcultas] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    try {
      const guardado = JSON.parse(window.localStorage.getItem(CLAVE_DE_COLUMNAS) ?? '[]')
      if (Array.isArray(guardado)) setOcultas(new Set(guardado.filter((x): x is string => typeof x === 'string')))
    } catch {
      /* nada guardado */
    }
  }, [])
  const elegirOcultas = (n: ReadonlySet<string>) => {
    setOcultas(n)
    window.localStorage.setItem(CLAVE_DE_COLUMNAS, JSON.stringify([...n]))
  }
  // El fondo elegido: solo se pinta lo que se reconoce (fondoCss / fondoAnimadoId), nunca una cadena cualquiera
  const [fondo, setFondo] = useState<Portada>({})
  useEffect(() => {
    try {
      const guardado = JSON.parse(window.localStorage.getItem(CLAVE_DE_FONDO) ?? '{}') as Portada
      if (guardado && (fondoCss(guardado) || fondoAnimadoId(guardado))) setFondo(guardado)
    } catch {
      /* nada guardado */
    }
  }, [])
  const elegirFondo = (p: Portada) => {
    setFondo(p)
    if (fondoCss(p) || fondoAnimadoId(p)) window.localStorage.setItem(CLAVE_DE_FONDO, JSON.stringify(p))
    else window.localStorage.removeItem(CLAVE_DE_FONDO)
  }
  const hayFondo = Boolean(fondoCss(fondo) || fondoAnimadoId(fondo))
  // Quién puede llevar un cliente («Persona»): dirección y los comerciales, sin repetir
  const personas = useMemo(() => {
    const vistos = new Set<string>()
    return [...direccion, ...team].filter((p) => (vistos.has(p.id) ? false : (vistos.add(p.id), true)))
  }, [direccion, team])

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
        // Una ficha que no está en el CRM (la que crea sola cada cita, o una que se ha quitado) no se pinta; la que se acaba de mover desde la Agenda entra
        if (fresca.en_crm === false) {
          setClients((prev) => prev.filter((c) => c.id !== fresca.id))
          return
        }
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
  // Solo las fichas que están en el CRM (migración 396): las que crea una cita nacen ocultas hasta que alguien las pasa con «Mover a CRM clientes».
  // Sin la 396 lanzada (en_crm no viene) se aproxima: fuera las fichas de cita que nadie ha tocado (siguen en «nuevo»)
  const enElCrm = useMemo(() => clients.filter((c) => c.en_crm ?? !(c.appointment_id && c.stage === 'nuevo')), [clients])
  const resumenes = useMemo(() => new Map(clients.map((c) => [c.id, resumenDeFila(c, historiales[c.id], notasPorCliente[c.id], ahora)])), [clients, historiales, notasPorCliente, ahora])
  const cifras = useMemo(() => cifrasDelPipeline(enElCrm, historiales, resumenes), [enElCrm, historiales, resumenes])

  // La búsqueda y el responsable valen para todos los grupos: los números de los grupos son los de lo que se está buscando
  const base = useMemo(() => filtrarClientes(enElCrm, { ...FILTRO_INICIAL, texto, responsable }, resumenes), [enElCrm, texto, responsable, resumenes])
  const porGrupo = useMemo(() => contarPorGrupo(base), [base])
  const delGrupo = useMemo(() => base.filter((c) => enElGrupo(c.stage, grupo)), [base, grupo])

  const cuentaCerrados = useMemo(() => cuentaDeCerrados(delGrupo), [delGrupo])
  const vencidas = useMemo(() => delGrupo.filter((c) => resumenes.get(c.id)?.accion?.estado === 'vencida').length, [delGrupo, resumenes])

  // Lo que la tabla sabe de cada fila además de la ficha: cuántos documentos y reuniones tiene, la última actividad y el nombre del responsable
  const datosDeFila = useMemo<DatosDeLaFila & { ficheros: ReadonlyMap<string, string[]>; comentarios: ReadonlyMap<string, number> }>(() => {
    const docs = new Map<string, number>()
    for (const d of documentos) docs.set(d.client_id, (docs.get(d.client_id) ?? 0) + 1)
    const reus = new Map<string, number>()
    for (const n of notas) if (n.client_id) reus.set(n.client_id, (reus.get(n.client_id) ?? 0) + 1)
    const ultimo = new Map<string, string>()
    for (const k of contactos) {
      const prev = ultimo.get(k.client_id)
      if (!prev || Date.parse(k.occurred_at) > Date.parse(prev)) ultimo.set(k.client_id, k.occurred_at)
    }
    const nombres = new Map(personas.map((p) => [p.id, p.full_name || p.email || '']))
    // Como la columna «Propuesta» de Notion: el nombre de cada fichero
    const ficheros = new Map<string, string[]>()
    for (const d of documentos) ficheros.set(d.client_id, [...(ficheros.get(d.client_id) ?? []), d.filename || 'Documento'])
    // Como el contador de comentarios de Notion junto al nombre: las tomas de contacto y notas de cada cliente
    const comentarios = new Map<string, number>()
    for (const k of contactos) comentarios.set(k.client_id, (comentarios.get(k.client_id) ?? 0) + 1)
    return { documentos: docs, reuniones: reus, ultimoContacto: ultimo, nombres, ficheros, comentarios }
  }, [documentos, notas, contactos, personas])

  const filasVisibles = useMemo(() => {
    const filtradas = delGrupo.filter((c) => {
      if (grupo === 'abiertos' && filtroFase !== 'todas' && c.stage !== filtroFase) return false
      if (grupo === 'cerrado' && c.stage !== (filtroCerrado === 'ganados' ? 'ganado' : 'perdido')) return false
      if (soloVencidas && resumenes.get(c.id)?.accion?.estado !== 'vencida') return false
      return true
    })
    if (orden) return ordenarTabla(filtradas, orden, datosDeFila)
    // El orden de siempre: en Cerrados, el último cierre; en Abiertos y Todos, por fecha del próximo paso (lo más urgente arriba, lo que no tiene fecha al final)
    if (grupo === 'cerrado') return ordenarCerrados(filtradas, filtroCerrado)
    // En Abiertos y Todos, el orden puesto a mano arrastrando las filas (las que aún no se han colocado, arriba por fecha de llamar)
    return ordenarAMano(filtradas, datosDeFila)
  }, [delGrupo, grupo, filtroFase, filtroCerrado, soloVencidas, resumenes, orden, datosDeFila])

  const selected = clients.find((c) => c.id === selectedId) ?? null
  const clientesLigeros = useMemo(() => clients.map((c) => ({ id: c.id, nombre: crmContact(c).name?.trim() || 'Sin nombre', empresa: crmContact(c).company?.trim() || null })), [clients])
  const sinCliente = notas.filter((n) => n.estado === 'sin_cita').length

  const stats = useMemo(() => {
    const won = enElCrm.filter((c) => c.stage === 'ganado')
    // Facturación del mes: el set up se cobra una sola vez, el mes que se cierra el cliente; el mantenimiento se cobra todos los meses mientras siga siendo cliente
    const now = toMadrid(new Date())
    const setupsThisMonth = won.reduce((sum, c) => {
      if (!c.closed_at) return sum
      const closed = toMadrid(c.closed_at)
      return closed.getFullYear() === now.getFullYear() && closed.getMonth() === now.getMonth() ? sum + (Number(c.setup_budget) || 0) : sum
    }, 0)
    const mrr = won.reduce((sum, c) => sum + (Number(c.maintenance_budget) || 0), 0)
    return { setupsThisMonth, mrr }
  }, [enElCrm])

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
      // Quitada del CRM desde su ficha: se cierra (la cita sigue en la Agenda)
      if (patch.en_crm === false) setSelectedId((sel) => (sel === id ? null : sel))
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
      if (patch.stage && !migracionFalta) {
        setHistoriales((h) => ({ ...h, [id]: [...(h[id] ?? []), { etapa: patch.stage as CrmStage, desde: new Date().toISOString(), origen: 'manual' }] }))
      }
    },
    [migracionFalta]
  )

  const { guardar: guardarSinMotivo } = useEdicionRapida(handlePatched)

  // COLOCAR UNA FILA A MANO (arrastrar ⋮⋮, como en Notion): el orden es de todos (columna `posicion`, migración 397). Se pinta al momento y se guarda detrás;
  // se calcula sobre la lista ENTERA, no solo lo que se ve con un filtro, para que lo oculto no se descoloque
  const puedeColocar = alcance.esDireccion && !orden && grupo !== 'cerrado'
  const mover = useCallback(
    async (id: string, destino: string, antes: boolean) => {
      const cambios = moverFila(ordenarAMano(enElCrm, datosDeFila), id, destino, antes)
      if (cambios.length === 0) return
      const nuevas = new Map(cambios.map((x) => [x.id, x.posicion]))
      setClients((prev) => prev.map((c) => (nuevas.has(c.id) ? { ...c, posicion: nuevas.get(c.id)! } : c)))
      const resultados = await Promise.all(cambios.map((x) => supabase.from('crm_clients').update({ posicion: x.posicion }).eq('id', x.id).select('id')))
      const fallo = resultados.find((r) => r.error)?.error as { code?: string; message?: string } | undefined
      if (fallo) {
        console.error('No se pudo guardar el orden:', fallo)
        const falta = fallo.code === '42703' || fallo.code === 'PGRST204' || /posicion/.test(fallo.message ?? '')
        toast.error(falta ? 'Falta lanzar la migración 397: el orden se ve aquí, pero no se guarda todavía.' : 'No se ha podido guardar el orden')
      } else if (resultados.some((r) => !r.data || r.data.length === 0)) {
        toast.error('Alguna fila no se ha podido colocar: tu usuario no puede cambiarla.')
      }
    },
    [enElCrm, datosDeFila, supabase]
  )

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
  /** «4 con la fecha pasada» de arriba: los abiertos con la fecha de llamar ya pasada */
  function verVencidas() {
    if (grupo === 'cerrado') setGrupo('abiertos')
    setFiltroFase('todas')
    setSoloVencidas(true)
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


  const sinNada = (
    <SinFilas icono={grupo === 'cerrado' ? <Trophy /> : <Handshake />}>
      {enElCrm.length === 0
        ? alcance.veTodos
          ? 'Todavía no hay clientes. Añade uno con «Nuevo cliente» o pásalo desde la ficha de su cita en la Agenda con «Mover a CRM clientes».'
          : 'Todavía no llevas ningún cliente. Cuando des de alta uno, o se te asigne uno, aparecerá aquí.'
        : base.length === 0
          ? 'Ningún cliente coincide con la búsqueda.'
          : grupo === 'cerrado'
            ? filtroCerrado === 'ganados'
              ? 'Todavía no hay clientes cerrados.'
              : 'No hay leads perdidos ni descartados.'
            : 'Nada en este grupo.'}
    </SinFilas>
  )

  return (
    <div className="crm-pagina relative isolate flex h-full min-h-0 flex-col" data-con-fondo={hayFondo ? '' : undefined}>
      {/* El fondo elegido, por detrás de todo y hasta los bordes de la ventana (se come el relleno de la página) */}
      {/* Sin fondo elegido, una luz suave de ambiente (naranja arriba a la izquierda, violeta a la derecha) en vez del negro liso */}
      <div aria-hidden className="crm-lienzo" data-fondo={fondoNecesitaCortina(fondo) ? 'true' : undefined} style={estiloDePortada(fondo, true) as CSSProperties | undefined}>
        <FondoAnimado valor={fondo} />
      </div>

      {/* ---------------- El título, como una página de Notion ---------------- */}
      <div className="flex shrink-0 items-end gap-1.5 pt-1">
        <h1 className="min-w-0 flex-1 truncate text-[28px] font-bold leading-[1.2] tracking-[-0.01em] text-[var(--ls-t1)] sm:text-[32px]">CRM de clientes</h1>
        {alcance.puedeVerLoDeDireccion && !migracionFalta && (
          <button type="button" onClick={() => setBandeja(true)} className={BOTON_SUAVE} title="Notas de las reuniones: las que no se han podido enlazar con un cliente y la sincronización con Gmail">
            <MailSearch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Notas de reunión</span>
            {sinCliente > 0 && <span className={INSIGNIA.contador}>{sinCliente}</span>}
          </button>
        )}
        {puedeVerCosteEquipo && (
          <button type="button" onClick={() => setShowBreakdown(true)} className={BOTON_SUAVE}>
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Desglose mes</span>
          </button>
        )}
      </div>

      {/* ---------------- Las cifras, como la descripción de la página ---------------- */}
      <p className="flex shrink-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 pb-3 pt-1 text-[13px] text-[var(--ls-t3)]">
        <span>
          <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{cifras.abiertos}</b> abiertos
        </span>
        <span aria-hidden>·</span>
        <span>
          <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{cifras.ganados}</b> cerrados{cifras.conversion !== null ? ` (${Math.round(cifras.conversion * 100)} % de los decididos)` : ''}
        </span>
        {cifras.accionesVencidas > 0 && (
          <>
            <span aria-hidden>·</span>
            <button type="button" onClick={verVencidas} className="rounded-[4px] px-0.5 hover:bg-[var(--ls-sup2)]" style={{ color: 'var(--nt-rojo-punto)' }} title="Ver solo los que tienen la fecha de llamar pasada">
              <b className="font-semibold tabular-nums">{cifras.accionesVencidas}</b> con la fecha pasada
            </button>
          </>
        )}
        {/* Los importes: dirección y los managers los ven; el comercial autónomo no */}
        {alcance.puedeVerImportes && (
          <>
            <span aria-hidden className="hidden sm:inline">·</span>
            <span className="hidden sm:inline" title="El set up se cobra el mes que se cierra el cliente; el mantenimiento, todos los meses">
              <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{euros(stats.mrr) ?? '0 €'}</b>/mes de mantenimiento{stats.setupsThisMonth > 0 ? ` · ${euros(stats.setupsThisMonth)} de set up este mes` : ''}
            </span>
          </>
        )}
        {/* El coste del equipo comercial es sueldo de empleados: SOLO DIRECCIÓN */}
        {puedeVerCosteEquipo && (
          <>
            <span aria-hidden className="hidden sm:inline">·</span>
            <span className="hidden items-center gap-1 sm:inline-flex" title={`Salarios ${dolares(teamCost.salaries)} + comisiones ${dolares(teamCost.commissions)}`}>
              coste comerciales
              <b className="font-semibold tabular-nums" style={{ color: profitable ? 'var(--nt-verde-punto)' : 'var(--nt-rojo-punto)' }}>
                {dolares(teamCost.total)}
              </b>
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
                  className="group inline-flex items-center gap-1 rounded-[4px] px-0.5 hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
                  title="Cambiar el tipo de cambio USD → EUR"
                >
                  ≈ {euros(Math.round(costInEuros))}
                  <Pencil className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              )}
            </span>
          </>
        )}
      </p>

      {/* ---------------- Las vistas y las acciones (la barra de una base de Notion) ---------------- */}
      <div className="flex shrink-0 items-center gap-0.5 border-b border-[var(--ls-linea)] pb-1.5">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Vista">
          {VISTAS.map((v) => {
            const activa = vista === v.id
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={activa}
                onClick={() => elegirVista(v.id)}
                className={`inline-flex h-[28px] shrink-0 items-center gap-1.5 rounded-[6px] px-2 text-[14px] ${activa ? 'bg-[var(--ls-sup2)] font-medium text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-[var(--ls-sup)] hover:text-[var(--ls-t1)]'}`}
              >
                {v.icono}
                <span className={activa ? '' : 'hidden sm:inline'}>{v.nombre}</span>
              </button>
            )
          })}
        </div>
        <span className="flex-1" />
        {vista === 'tabla' && orden && (
          <button type="button" onClick={() => setOrden(null)} className={BOTON_ICONO} title="Quitar el orden por columna (vuelve al orden de la tabla, el que se coloca arrastrando las filas)">
            <ArrowUpDown className="h-4 w-4 text-[var(--ls-acc)]" />
          </button>
        )}
        {vista === 'tabla' && <MenuDeColumnas esDireccion={alcance.esDireccion} ocultas={ocultas} onCambiar={elegirOcultas} />}
        {vista === 'tabla' && (
          <button type="button" onClick={() => elegirAgrupar(!agrupar)} aria-pressed={agrupar} className={BOTON_ICONO} title={agrupar ? 'Quitar los bloques por estado' : 'Agrupar por estado'}>
            <Rows3 className={`h-4 w-4 ${agrupar ? 'text-[var(--ls-acc)]' : ''}`} />
          </button>
        )}
        <SelectorDePortada valor={fondo} onElegir={elegirFondo} titulo="Fondo del CRM" animados conSubida={currentUser.role === 'admin'}>
          <button type="button" className={BOTON_ICONO} title="Fondo: colores, degradados, dibujos y efectos" aria-label="Fondo del CRM">
            <Palette className={`h-4 w-4 ${hayFondo ? 'text-[var(--ls-acc)]' : ''}`} />
          </button>
        </SelectorDePortada>
        {buscando || texto ? (
          <span className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--ls-t4)]" />
            <input
              autoFocus={buscando}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onBlur={() => setBuscando(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setTexto('')
                  setBuscando(false)
                }
              }}
              placeholder="Escribe para buscar…"
              aria-label="Buscar"
              className="h-[28px] w-[min(220px,52vw)] rounded-[6px] bg-[var(--ls-sup)] pl-7 pr-2 text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] focus:shadow-[0_0_0_1.5px_var(--ls-acc-graf)]"
            />
          </span>
        ) : (
          <button type="button" onClick={() => setBuscando(true)} className={BOTON_ICONO} title="Buscar cliente, empresa, email…">
            <Search className="h-4 w-4" />
          </button>
        )}
        {/* Dar de alta un cliente: dirección (con cualquier responsable) y el comercial autónomo (solo a su nombre). La RLS de la 261 lo dice igual */}
        {alcance.puedeAlta && (
          <Boton tono="primario" alto onClick={() => setShowNewLead(true)} icono={<Plus />}>
            Nuevo
          </Boton>
        )}
      </div>

      {/* ---------------- Los filtros, en pastillas (el «+ Filtrar» de Notion) ---------------- */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto py-2">
        {GRUPOS_DE_LA_TABLA.map((g) => (
          <button key={g.id} type="button" onClick={() => elegirGrupo(g.id)} aria-pressed={grupo === g.id} className={pildora(grupo === g.id)}>
            {g.nombre}
            <span className="tabular-nums opacity-70">{porGrupo[g.id]}</span>
          </button>
        ))}
        <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-[var(--ls-linea2)]" />
        {grupo === 'abiertos' && (
          <SelectorEnPildora activo={filtroFase !== 'todas'} etiqueta="Estado" value={filtroFase} onChange={(v) => setFiltroFase(v as CrmStage | 'todas')}>
            <option value="todas">Todos ({delGrupo.length})</option>
            {FASES_ABIERTAS.map((f) => (
              <option key={f} value={f}>
                {ESTADO_EN_LA_TABLA[f]} ({delGrupo.filter((c) => c.stage === f).length})
              </option>
            ))}
          </SelectorEnPildora>
        )}
        {grupo === 'cerrado' && (
          <SelectorEnPildora activo etiqueta="Estado" value={filtroCerrado} onChange={(v) => setFiltroCerrado(v as FiltroDeCerrado)}>
            <option value="ganados">Cliente cerrado ({cuentaCerrados.ganados})</option>
            <option value="perdidos">Perdido ({cuentaCerrados.perdidos})</option>
          </SelectorEnPildora>
        )}
        {alcance.veTodos && (
          <SelectorEnPildora activo={responsable !== 'todos'} etiqueta="Persona" value={responsable} onChange={setResponsable}>
            <option value="todos">Todas</option>
            <option value="sin">Sin asignar</option>
            <OpcionesDePersona personas={personas} />
          </SelectorEnPildora>
        )}
        {vencidas > 0 && grupo !== 'cerrado' && (
          <button type="button" onClick={() => setSoloVencidas((v) => !v)} aria-pressed={soloVencidas} className={pildora(soloVencidas)}>
            Fecha pasada
            <span className="tabular-nums" style={{ color: soloVencidas ? undefined : 'var(--nt-rojo-punto)' }}>
              {vencidas}
            </span>
            {soloVencidas && <X className="h-3 w-3" />}
          </button>
        )}
      </div>

      {/* ---------------- La tabla, el calendario o el tablero (con un fondo elegido, en su tarjeta para que se lea) ---------------- */}
      <div className="crm-cristal flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-[var(--crm-borde)] bg-[var(--crm-superficie)] px-1.5 pb-1 pt-1.5 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.55)]">
        {vista === 'tabla' && (
          <TablaCrm
            filas={filasVisibles}
            alcance={alcance}
            personas={personas}
            orden={orden}
            onOrden={(col: ColumnaOrdenable) => setOrden((o) => siguienteOrden(o, col))}
            ficheros={datosDeFila.ficheros}
            comentarios={datosDeFila.comentarios}
            reuniones={datosDeFila.reuniones}
            ultimoContacto={datosDeFila.ultimoContacto}
            seleccionado={selectedId}
            onAbrir={abrir}
            onGuardar={guardar}
            ahora={ahora}
            onNuevo={alcance.puedeAlta ? () => setShowNewLead(true) : null}
            vacio={sinNada}
            motivos={motivos}
            agrupar={agrupar}
            ocultas={ocultas}
            onMover={puedeColocar ? mover : null}
            clave={`${grupo}-${filtroFase}-${filtroCerrado}-${soloVencidas}-${responsable}`}
          />
        )}
        {vista === 'calendario' && <CalendarioCrm clientes={filasVisibles} puedeMover={alcance.puedeMover} onAbrir={(id) => abrir(id)} onGuardar={guardar} />}
        {vista === 'tablero' && (
          <TableroCrm
            clientes={filasVisibles}
            grupo={grupo}
            team={personas}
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
          {vista === 'tabla' && ` · clic en una cabecera para ordenar · clic en una fila para abrir su ficha${puedeColocar ? ' · arrastra ⋮⋮ para subirla o bajarla' : ''}`}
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
            className="crm-cristal crm-ficha-panel absolute inset-y-0 right-0 z-30 flex w-full flex-col overflow-hidden border-l border-[var(--crm-borde)] shadow-[-18px_0_40px_-12px_rgba(0,0,0,0.45)] lg:w-[min(780px,64%)] lg:rounded-l-[14px]"
            aria-label="Ficha del cliente"
          >
            <FichaHub
              key={selected.id}
              client={selected}
              team={personas}
              currentUser={currentUser}
              onPatched={(patch) => handlePatched(selected.id, patch)}
              alcance={alcance}
              historialInicial={historiales[selected.id] ?? []}
              migracionFaltaInicial={migracionFalta}
              clientes={clientesLigeros}
              onNotasCambiadas={refrescarNotas}
              pestanaInicial={pestanaDeFicha}
              onCerrar={cerrarFicha}
              onDocumentos={(lista) => setDocumentos((prev) => [...prev.filter((d) => d.client_id !== selected.id), ...lista.map((d) => ({ id: d.id, client_id: d.client_id, filename: d.filename }))])}
            />
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>{showBreakdown && <MonthBreakdown clients={enElCrm} team={team} hours={hours} rates={rates} qualified={qualified} usdEur={usdEur} onClose={() => setShowBreakdown(false)} />}</AnimatePresence>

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
              setFiltroFase('todas')
            }}
          />
        )}
      </AnimatePresence>

      {alcance.puedeVerLoDeDireccion && <BandejaDeNotas abierta={bandeja} onCerrar={() => setBandeja(false)} clientes={clientesLigeros} onCambio={() => void refrescarNotas()} />}
    </div>
  )
}

'use client'

import { TusCuentasHoy } from './TusCuentasHoy'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AlertCircle, AtSign, CheckCircle2, ChevronLeft, ChevronRight, Eye, ListChecks, Loader2, Lock, MessageSquare, NotebookPen, Plus, Sun, Trash2, UserPlus, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar } from './AvatarTC'
import { columnaDelApunte, fechaDelApunte, textoDelPunto } from '@/lib/tareas-clientes/apunte'
import { hoyEnEspana } from '@/lib/tareas-clientes/filtros'
import { idNuevoDePunto, progresoDelPlan, repartirPorFecha, saludoDeLaHora, sumarDiasA, type PuntoDelPlan } from '@/lib/tareas-clientes/mi-dia'
import type { DatosDeMiDia } from '@/lib/tareas-clientes/mi-dia-servidor'
import type { TareaLigera } from '@/lib/tareas-clientes/servidor'
import type { ClienteTC, PersonaTC } from '@/lib/tareas-clientes/tipos'
import { BASE, pedir } from './api'
import { CalendarioDelBriefing } from './CalendarioDelBriefing'
import { NuevoApunte } from './NuevoApunte'
import { useBloqueadas } from './contexto'
import { fechaCorta } from './ui'
import { estaHechaLaTarea, type MapaDeClientes } from './vistas'

/**
 * «MI DÍA»: el sitio desde el que se trabaja. A la izquierda, el calendario: cada día con plan o anotaciones lleva su marca y con un clic se abre lo que se hizo ese día (lo
 * que antes eran las páginas «Briefing de …» de Notion). En el centro, el briefing del día elegido: el plan como checklist y las anotaciones. A la derecha, mis tareas, lo
 * que ha pasado desde la última vez (comentarios y menciones, tareas nuevas) y el bloc fijo. Los avisos están en la campana.
 * Un administrador puede mirar el briefing de cualquiera del equipo (solo leer).
 */

const AUTOGUARDADO_MS = 700
const REFRESCO_MS = 60_000

const hace = (iso: string): string => {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (s < 45) return 'ahora'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  if (s < 86_400) return `hace ${Math.round(s / 3600)} h`
  if (s < 7 * 86_400) return `hace ${Math.round(s / 86_400)} d`
  return fechaCorta(iso)
}

const diaLegible = (dia: string, hoy: string): string => {
  const f = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${dia}T00:00:00Z`))
  return dia === hoy ? `Hoy · ${f}` : dia === sumarDiasA(hoy, -1) ? `Ayer · ${f}` : dia === sumarDiasA(hoy, 1) ? `Mañana · ${f}` : f
}

export interface PropsDeMiDia {
  miId: string
  esAdmin: boolean
  personas: readonly PersonaTC[]
  tareas: readonly TareaLigera[]
  clientes: readonly ClienteTC[]
  mapa: MapaDeClientes
  abierta: string | null
  onAbrir: (id: string) => void
  onCambiar: (id: string, cambios: Record<string, unknown>) => void
  /** Crea una tarea en el tablero de un cliente; null = no se ha podido (y ya se ha dicho por qué) */
  onCrear: (clienteId: string, estado: string | null, titulo: string, extra: Record<string, unknown>) => Promise<TareaLigera | null>
}

function Anillo({ porcentaje, tamano = 54 }: { porcentaje: number; tamano?: number }) {
  const r = (tamano - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={tamano} height={tamano} viewBox={`0 0 ${tamano} ${tamano}`} role="img" aria-label={`${porcentaje} % del plan hecho`} className="tc-dia-anillo">
      <circle cx={tamano / 2} cy={tamano / 2} r={r} fill="none" stroke="var(--ls-linea2)" strokeWidth="5" />
      <circle cx={tamano / 2} cy={tamano / 2} r={r} fill="none" stroke={porcentaje === 100 ? 'var(--ls-e-verde)' : 'var(--ls-acc-graf)'} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - porcentaje / 100)} transform={`rotate(-90 ${tamano / 2} ${tamano / 2})`} style={{ transition: 'stroke-dashoffset 0.4s ease' }} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--ls-t1)">{porcentaje}%</text>
    </svg>
  )
}

function FilaDeTarea({ t, mapa, activa, onAbrir, alPlan }: { t: TareaLigera; mapa: MapaDeClientes; activa: boolean; onAbrir: (id: string) => void; alPlan?: () => void }) {
  const cliente = mapa.get(t.cliente_id)
  const bloqueada = useBloqueadas().has(t.id)
  const dia = (t.fecha_fin ?? t.fecha_inicio)?.slice(0, 10)
  return (
    <li className="tc-dia-tarea group/f" data-activa={activa ? 'true' : undefined}>
      <button type="button" className="tc-dia-tarea-cuerpo" onClick={() => onAbrir(t.id)}>
        <span className="text-[14px] leading-none">{t.icono ?? cliente?.icono ?? '•'}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--ls-t1)]">{t.titulo || 'Sin título'}</span>
        {bloqueada && <span className="tc-aviso-bloqueo !mt-0 shrink-0"><Lock className="h-3 w-3" /></span>}
        <span className="hidden shrink-0 truncate text-[11.5px] text-[var(--ls-t4)] sm:block sm:max-w-[120px]">{cliente?.nombre}</span>
        {dia && <span className="shrink-0 text-[11.5px] tabular-nums text-[var(--ls-t3)]">{fechaCorta(t.fecha_fin ?? t.fecha_inicio)}</span>}
      </button>
      {alPlan && <button type="button" onClick={alPlan} className="tc-icono-boton !h-6 !w-6 opacity-0 focus-visible:opacity-100 group-hover/f:opacity-100" aria-label={`Añadir «${t.titulo || 'tarea'}» al plan de hoy`} title="Añadir al plan de hoy"><Plus className="h-3 w-3" /></button>}
    </li>
  )
}

export function MiDia({ miId, esAdmin, personas, tareas, clientes, mapa, abierta, onAbrir, onCrear }: PropsDeMiDia) {
  const [hoy, setHoy] = useState(hoyEnEspana())
  const [dia, setDia] = useState(hoyEnEspana())
  const [usuario, setUsuario] = useState<string | null>(null)
  const [datos, setDatos] = useState<DatosDeMiDia | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<PuntoDelPlan[]>([])
  const [revision, setRevision] = useState('')
  const [notas, setNotas] = useState('')
  const [guardado, setGuardado] = useState<'ok' | 'guardando' | 'error'>('ok')
  const sucioPlan = useRef(false)
  const sucioRevision = useRef(false)
  const sucioNotas = useRef(false)
  const temporizador = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const diaActual = useRef(dia)
  diaActual.current = dia
  const usuarioActual = useRef(usuario)
  usuarioActual.current = usuario
  const ultimo = useRef({ plan, revision, notas })
  ultimo.current = { plan, revision, notas }
  const enPantalla = useRef(true)
  useEffect(() => {
    enPantalla.current = true
    return () => {
      enPantalla.current = false
    }
  }, [])

  const de = usuario ?? miId
  const soloLectura = usuario !== null && usuario !== miId
  const nombreDe = useCallback((id: string) => personas.find((p) => p.id === id)?.nombre ?? '', [personas])
  const miNombre = nombreDe(miId).split(' ')[0]

  /* ---- Cargar ---- */
  const cargar = useCallback(
    async (completo: boolean) => {
      try {
        const q = new URLSearchParams({ dia: diaActual.current })
        if (usuarioActual.current) q.set('usuario', usuarioActual.current)
        const d = await pedir<DatosDeMiDia>(`${BASE}/mi-dia?${q}`)
        setError(null)
        setHoy(d.hoy)
        setDatos(d)
        // Lo que se está escribiendo no se pisa con lo que hay guardado
        if (completo || !sucioPlan.current) setPlan(d.briefing.plan)
        if (completo || !sucioRevision.current) setRevision(d.briefing.revision)
        if (completo || !sucioNotas.current) setNotas(d.notas)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se ha podido abrir «Mi día»')
      }
    },
    []
  )

  useEffect(() => {
    sucioPlan.current = sucioRevision.current = false
    setDatos((d) => (d ? { ...d, briefing: { ...d.briefing, dia } } : d))
    void cargar(true)
  }, [dia, usuario, cargar])

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && void cargar(false), REFRESCO_MS)
    const alVolver = () => document.visibilityState === 'visible' && void cargar(false)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [cargar])

  /* ---- Guardar (con espera: no se guarda en cada letra) ---- */
  const programar = useCallback((clave: string, trabajo: () => Promise<void>) => {
    if (temporizador.current[clave]) clearTimeout(temporizador.current[clave])
    setGuardado('guardando')
    temporizador.current[clave] = setTimeout(() => {
      void trabajo()
        .then(() => setGuardado('ok'))
        .catch((e) => {
          setGuardado('error')
          toast.error(e instanceof Error ? e.message : 'No se ha podido guardar')
        })
    }, AUTOGUARDADO_MS)
  }, [])

  const guardarPlan = useCallback(
    (nuevoPlan: PuntoDelPlan[]) => {
      setPlan(nuevoPlan)
      ultimo.current = { ...ultimo.current, plan: nuevoPlan }
      sucioPlan.current = true
      const delDia = diaActual.current
      programar('plan', async () => {
        await pedir(`${BASE}/mi-dia`, { metodo: 'PUT', cuerpo: { dia: delDia, plan: nuevoPlan } })
        sucioPlan.current = false
      })
    },
    [programar]
  )
  const guardarRevision = useCallback(
    (texto: string) => {
      setRevision(texto)
      sucioRevision.current = true
      const delDia = diaActual.current
      programar('revision', async () => {
        await pedir(`${BASE}/mi-dia`, { metodo: 'PUT', cuerpo: { dia: delDia, revision: texto } })
        sucioRevision.current = false
      })
    },
    [programar]
  )
  const guardarNotas = useCallback(
    (texto: string) => {
      setNotas(texto)
      sucioNotas.current = true
      programar('notas', async () => {
        await pedir(`${BASE}/mi-dia/notas`, { metodo: 'PUT', cuerpo: { texto } })
        sucioNotas.current = false
      })
    },
    [programar]
  )

  // Al irse de la pantalla no se pierde lo último escrito
  useEffect(
    () => () => {
      for (const t of Object.values(temporizador.current)) clearTimeout(t)
      const enviar = (url: string, cuerpo: unknown) => void fetch(url, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
      if (sucioPlan.current && !usuarioActual.current) enviar(`${BASE}/mi-dia`, { dia: diaActual.current, plan: ultimo.current.plan })
      if (sucioRevision.current && !usuarioActual.current) enviar(`${BASE}/mi-dia`, { dia: diaActual.current, revision: ultimo.current.revision })
      if (sucioNotas.current) enviar(`${BASE}/mi-dia/notas`, { texto: ultimo.current.notas })
    },
    []
  )

  /* ---- El plan ---- */
  const añadirPunto = (texto: string, tarea?: TareaLigera) => {
    const limpio = texto.replace(/\s+/g, ' ').trim()
    if (!limpio || soloLectura) return
    if (tarea && plan.some((p) => p.tarea_id === tarea.id)) return toast.message('Esa tarea ya está en el plan')
    guardarPlan([...plan, { id: idNuevoDePunto(), texto: limpio, hecho: false, tarea_id: tarea?.id ?? null, cliente_id: tarea?.cliente_id ?? null }])
  }
  /**
   * Una tarea escrita en el plan con «/»: se crea en el tablero del cliente, para ese día y con quien la apunta de responsable, y queda enlazada en el plan del día en que se
   * escribió. Crearla tarda un momento: si mientras tanto se ha pasado a otro día (o a otra pantalla), se apunta en el suyo, no en el que se está viendo.
   */
  const crearTareaDelPlan = async (cliente: ClienteTC, titular: string, delDia: string): Promise<boolean> => {
    const tarea = await onCrear(cliente.id, columnaDelApunte(cliente), titular, { responsables: [miId], fecha_inicio: fechaDelApunte(delDia, hoy) })
    if (!tarea) return false
    const punto: PuntoDelPlan = { id: idNuevoDePunto(), texto: textoDelPunto(cliente.nombre, titular), hecho: false, tarea_id: tarea.id, cliente_id: cliente.id }
    if (enPantalla.current && diaActual.current === delDia && (usuarioActual.current === null || usuarioActual.current === miId)) {
      guardarPlan([...ultimo.current.plan, punto])
      return true
    }
    try {
      const suyo = await pedir<DatosDeMiDia>(`${BASE}/mi-dia?${new URLSearchParams({ dia: delDia })}`)
      await pedir(`${BASE}/mi-dia`, { metodo: 'PUT', cuerpo: { dia: delDia, plan: [...suyo.briefing.plan, punto] } })
    } catch {
      toast.error('La tarea está creada en el tablero, pero no se ha podido apuntar en el plan', { description: punto.texto })
    }
    return true
  }
  const cambiarPunto = (id: string, cambios: Partial<PuntoDelPlan>) => guardarPlan(plan.map((p) => (p.id === id ? { ...p, ...cambios } : p)))
  const quitarPunto = (id: string) => guardarPlan(plan.filter((p) => p.id !== id))

  /* ---- Mis tareas ---- */
  const lasDe = useMemo(() => tareas.filter((t) => t.responsables.includes(de) && !estaHechaLaTarea(t, mapa)), [tareas, de, mapa])
  const reparto = useMemo(() => repartirPorFecha(lasDe, hoy), [lasDe, hoy])
  const tareasPorDia = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of lasDe) {
      const d = (t.fecha_fin ?? t.fecha_inicio)?.slice(0, 10)
      if (d) m.set(d, (m.get(d) ?? 0) + 1)
    }
    return m
  }, [lasDe])
  const lasTareasDe = useMemo(() => new Map(tareas.map((t) => [t.id, t])), [tareas])
  const progreso = progresoDelPlan(plan)
  const enPlan = new Set(plan.map((p) => p.tarea_id).filter(Boolean))

  const grupo = (titulo: string, lista: TareaLigera[], tono?: string, abiertoPorDefecto = true) =>
    lista.length === 0 ? null : (
      <details open={abiertoPorDefecto} className="tc-dia-grupo" style={{ '--tono': tono } as CSSProperties}>
        <summary><span>{titulo}</span><span className="tc-contador">{lista.length}</span></summary>
        <ul className="flex flex-col gap-0.5">
          {lista.map((t) => <FilaDeTarea key={t.id} t={t} mapa={mapa} activa={abierta === t.id} onAbrir={onAbrir} alPlan={soloLectura || enPlan.has(t.id) ? undefined : () => añadirPunto(`${mapa.get(t.cliente_id)?.nombre ? `${mapa.get(t.cliente_id)?.nombre} ⇒ ` : ''}${t.titulo || 'Tarea sin título'}`, t)} />)}
        </ul>
      </details>
    )

  if (error && !datos) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
        <AlertCircle className="h-5 w-5 text-[var(--ls-e-rojo)]" />
        <p className="text-[13px] text-[var(--ls-t2)]">{error}</p>
        <button type="button" onClick={() => void cargar(true)} className="tc-boton-primario">Reintentar</button>
      </div>
    )
  }

  const esHoy = dia === hoy
  const nuevas = (datos?.nuevas ?? []).filter((n) => lasTareasDe.has(n.tarea_id))
  const comentarios = datos?.comentarios ?? []

  return (
    <div className="tc-dia">
      <header className="tc-dia-cabecera">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[12.5px] text-[var(--ls-t3)]"><Sun className="h-3.5 w-3.5 text-[var(--ls-acc)]" />{soloLectura ? `Briefing de ${nombreDe(de) || 'otra persona'}` : `${saludoDeLaHora()}${miNombre ? `, ${miNombre}` : ''}`}</p>
          <h1 className="mt-0.5 text-[24px] font-semibold leading-tight text-[var(--ls-t1)] first-letter:uppercase">{diaLegible(dia, hoy)}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="tc-chip-estado" aria-live="polite">
            {guardado === 'guardando' && <><Loader2 className="h-3 w-3 animate-spin" /> Guardando…</>}
            {guardado === 'ok' && <><CheckCircle2 className="h-3 w-3 text-[var(--ls-e-verde)]" /> Guardado</>}
            {guardado === 'error' && <><AlertCircle className="h-3 w-3 text-[var(--ls-e-rojo)]" /> Sin guardar</>}
          </span>
          <div className="tc-split">
            <button type="button" className="tc-boton-herramienta !rounded-r-none" aria-label="Día anterior" onClick={() => setDia(sumarDiasA(dia, -1))}><ChevronLeft className="h-3.5 w-3.5" /></button>
            <button type="button" className="tc-boton-herramienta !rounded-none" disabled={esHoy} onClick={() => setDia(hoy)}>Hoy</button>
            <button type="button" className="tc-boton-herramienta !rounded-l-none" aria-label="Día siguiente" onClick={() => setDia(sumarDiasA(dia, 1))}><ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
          <input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} aria-label="Elegir día" className="tc-fecha" />
          <Anillo porcentaje={progreso.porcentaje} />
        </div>
      </header>

      {soloLectura && (
        <div className="tc-dia-aviso"><Eye className="h-3.5 w-3.5" /> Estás viendo el briefing de {nombreDe(de) || 'otra persona'}; solo se puede leer. <button type="button" onClick={() => setUsuario(null)} className="underline">Volver al mío</button></div>
      )}
      {datos && !datos.disponible && <div className="tc-dia-aviso" data-tono="ambar"><AlertCircle className="h-3.5 w-3.5" /> Falta lanzar la migración 279 en Supabase para guardar el briefing y las anotaciones.</div>}

      {esAdmin && datos?.equipo && datos.equipo.length > 0 && (
        <div className="tc-dia-equipo" aria-label="El equipo hoy">
          {datos.equipo.map((p) => (
            <button key={p.id} type="button" onClick={() => setUsuario(p.id === miId ? null : p.id)} aria-pressed={de === p.id} className="tc-dia-persona" title={p.total === 0 ? 'Sin plan hoy' : `${p.hechos} de ${p.total} puntos hechos`}>
              <Avatar id={p.id} nombre={p.nombre} tamano={20} />
              <span className="truncate">{p.nombre.split(' ')[0]}</span>
              <span className="tabular-nums text-[11px] text-[var(--ls-t4)]">{p.total === 0 ? '—' : `${p.hechos}/${p.total}`}</span>
            </button>
          ))}
        </div>
      )}

      {/* Lo que espera en cada cuenta que lleva (o la persona que se está mirando): ciclo y avisos de PPC, SEO y Cumplimiento */}
      {esHoy && <TusCuentasHoy usuario={soloLectura ? de : null} />}

      <div className="tc-dia-rejilla">
        <div className="tc-dia-col-calendario">
          <CalendarioDelBriefing dia={dia} hoy={hoy} usuario={usuario} plan={plan} revision={revision} tareasPorDia={tareasPorDia} onElegir={setDia} />
        </div>

        <div className="tc-dia-principal">
          <section className="tc-dia-tarjeta" aria-label="Plan del día">
            <h2 className="tc-seccion-titulo"><ListChecks className="h-3.5 w-3.5" /> Plan del día <span className="tc-contador">{progreso.hechos}/{progreso.total}</span></h2>
            {!datos && <div className="tc-esqueleto h-24 w-full" role="status" aria-label="Cargando" />}
            <ul className="flex flex-col gap-0.5">
              {plan.map((p) => {
                const t = p.tarea_id ? lasTareasDe.get(p.tarea_id) : undefined
                const cliente = p.cliente_id ? mapa.get(p.cliente_id) : undefined
                return (
                  <li key={p.id} className="tc-subtarea group/s">
                    <input type="checkbox" className="tc-casilla" checked={p.hecho} disabled={soloLectura} aria-label={`Hecho: ${p.texto}`} onChange={(e) => cambiarPunto(p.id, { hecho: e.target.checked })} />
                    <input
                      defaultValue={p.texto}
                      key={`${p.id}-${p.texto}`}
                      readOnly={soloLectura}
                      aria-label="Punto del plan"
                      maxLength={300}
                      onBlur={(e) => {
                        const v = e.target.value.replace(/\s+/g, ' ').trim()
                        if (!v) e.target.value = p.texto
                        else if (v !== p.texto) cambiarPunto(p.id, { texto: v })
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      className={`tc-subtarea-titulo ${p.hecho ? 'tc-hecha' : ''}`}
                    />
                    {t && <button type="button" onClick={() => onAbrir(t.id)} className="tc-dia-enlace" title="Abrir la tarea">{cliente?.icono ?? '↗'} Abrir</button>}
                    {!soloLectura && <button type="button" onClick={() => quitarPunto(p.id)} aria-label={`Quitar «${p.texto}» del plan`} className="tc-icono-boton opacity-0 group-hover/s:opacity-100 focus-visible:opacity-100"><Trash2 className="h-3 w-3" /></button>}
                  </li>
                )
              })}
              {datos && plan.length === 0 && <li className="px-1 py-2 text-[12.5px] text-[var(--ls-t4)]">{soloLectura ? 'No hay plan este día.' : 'Escribe qué vas a hacer, crea una tarea empezando por «/», o añade las que ya tienes con el «+» de «Mis tareas».'}</li>}
            </ul>
            {!soloLectura && <NuevoApunte dia={dia} hoy={hoy} clientes={clientes} responsable={miNombre} onNota={añadirPunto} onTarea={crearTareaDelPlan} />}
          </section>

          {/* Administradores: debajo de su plan, el de cada uno del equipo ese día (solo leer; un clic en el nombre abre su día entero) */}
          {!soloLectura && datos?.planesDelEquipo && datos.planesDelEquipo.length > 0 && (
            <section className="tc-dia-tarjeta" aria-label="Plan del equipo">
              <h2 className="tc-seccion-titulo"><Users className="h-3.5 w-3.5" /> Plan del equipo
                <span className="ml-auto hidden text-[11px] font-normal normal-case tracking-normal text-[var(--ls-t4)] sm:inline">{esHoy ? 'Lo que lleva cada uno hoy' : 'Lo que llevó cada uno ese día'}</span>
              </h2>
              <div className="flex flex-col gap-3">
                {datos.planesDelEquipo.map((c) => {
                  const pr = progresoDelPlan(c.plan)
                  return (
                    <div key={c.id} className="flex flex-col gap-0.5">
                      <button type="button" onClick={() => setUsuario(c.id)} className="group/p flex items-center gap-2 rounded-[6px] px-1 py-1 text-left hover:bg-[var(--ls-sup2)]" title={`Abrir el día de ${c.nombre}`}>
                        <Avatar id={c.id} nombre={c.nombre} tamano={20} />
                        <span className="truncate text-[13px] font-semibold text-[var(--ls-t1)]">{c.nombre}</span>
                        {c.plan.length > 0 && !c.sinAbrir && <span className="tc-contador">{pr.hechos}/{pr.total}</span>}
                        {c.sinAbrir && <span className="text-[11.5px] text-[var(--ls-t4)]">{c.plan.length > 0 ? 'aún no ha abierto su día · lo pendiente de su último día' : esHoy || dia > hoy ? 'aún no ha abierto su día' : 'sin plan ese día'}</span>}
                        <span className="ml-auto text-[11.5px] text-[var(--ls-t4)] opacity-0 transition-opacity group-hover/p:opacity-100">Ver su día →</span>
                      </button>
                      {c.plan.length > 0 && (
                        <ul className="ml-[30px] flex flex-col">
                          {c.plan.map((p) => {
                            const t = p.tarea_id ? tareas.find((x) => x.id === p.tarea_id) : undefined
                            return (
                              <li key={p.id} className="flex min-h-[26px] items-center gap-2">
                                <input type="checkbox" className="tc-casilla" checked={p.hecho} disabled readOnly aria-label={`${c.nombre}: ${p.texto}${p.hecho ? ' (hecho)' : ''}`} />
                                <span className={`min-w-0 flex-1 text-[13px] ${p.hecho ? 'tc-hecha text-[var(--ls-t3)]' : c.sinAbrir ? 'text-[var(--ls-t3)]' : 'text-[var(--ls-t1)]'}`}>{p.texto}</span>
                                {t && <button type="button" onClick={() => onAbrir(t.id)} className="tc-dia-enlace" title="Abrir la tarea">{(p.cliente_id ? mapa.get(p.cliente_id)?.icono : null) ?? '↗'} Abrir</button>}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="tc-dia-tarjeta" aria-label="Anotaciones del día">
            <h2 className="tc-seccion-titulo"><NotebookPen className="h-3.5 w-3.5" /> Anotaciones del día
              <span className="ml-auto hidden text-[11px] font-normal normal-case tracking-normal text-[var(--ls-t4)] sm:inline">Cada día tiene las suyas: elige otro día en el calendario para verlas</span>
            </h2>
            <textarea value={revision} readOnly={soloLectura} onChange={(e) => guardarRevision(e.target.value)} rows={18} maxLength={30000} placeholder={soloLectura ? 'Sin anotaciones este día.' : 'Apunta lo que pase hoy: lo que has hecho, lo que se ha atascado, lo que queda para mañana, números, recordatorios… se guarda solo.'} aria-label="Anotaciones del día" className="tc-dia-texto" />
          </section>

        </div>

        <aside className="tc-dia-lateral">
          <section className="tc-dia-tarjeta" aria-label={soloLectura ? 'Sus tareas' : 'Mis tareas'}>
            <h2 className="tc-seccion-titulo"><ListChecks className="h-3.5 w-3.5" /> {soloLectura ? 'Sus tareas' : 'Mis tareas'} <span className="tc-contador">{lasDe.length}</span></h2>
            {lasDe.length === 0 ? (
              <p className="px-1 py-2 text-[12.5px] text-[var(--ls-t4)]">Nada pendiente. 🎉</p>
            ) : (
              <div className="tc-dia-mis-tareas flex flex-col gap-2">
                {grupo('Vencidas', reparto.vencidas, 'var(--tc-red)')}
                {grupo('Hoy', reparto.hoy, 'var(--tc-orange)')}
                {grupo('Esta semana', reparto.semana, 'var(--tc-blue)')}
                {grupo('Más adelante', reparto.despues, undefined, false)}
                {grupo('Sin fecha', reparto.sinFecha, undefined, reparto.vencidas.length + reparto.hoy.length + reparto.semana.length === 0)}
              </div>
            )}
          </section>

          <section className="tc-dia-tarjeta" aria-label="Comentarios y menciones">
            <h2 className="tc-seccion-titulo"><MessageSquare className="h-3.5 w-3.5" /> Comentarios <span className="tc-contador">{comentarios.length}</span></h2>
            {comentarios.length === 0 && <p className="text-[12px] text-[var(--ls-t4)]">Nada nuevo en los últimos 14 días.</p>}
            <ul className="flex flex-col gap-2">
              {comentarios.slice(0, 8).map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onAbrir(c.tarea_id)} className="tc-dia-item">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t3)]"><Avatar id={c.autor} nombre={c.autor} tamano={16} /><b className="font-medium text-[var(--ls-t2)]">{c.autor}</b>{c.me_menciona && <span className="inline-flex items-center gap-0.5 rounded bg-[var(--ls-acc-suave)] px-1 text-[10.5px] text-[var(--ls-acc)]"><AtSign className="h-2.5 w-2.5" />te menciona</span>}<span className="ml-auto">{hace(c.creado_en)}</span></span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-[var(--ls-t4)]">en {c.tarea}</span>
                    <span className="mt-0.5 line-clamp-2 text-[12.5px] text-[var(--ls-t2)]">{c.cuerpo}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="tc-dia-tarjeta" aria-label="Tareas nuevas">
            <h2 className="tc-seccion-titulo"><UserPlus className="h-3.5 w-3.5" /> Nuevas para mí <span className="tc-contador">{nuevas.length}</span></h2>
            {nuevas.length === 0 && <p className="text-[12px] text-[var(--ls-t4)]">Nada nuevo esta semana.</p>}
            <ul className="flex flex-col gap-1">
              {nuevas.slice(0, 8).map((n) => {
                const t = lasTareasDe.get(n.tarea_id)
                return t ? (
                  <li key={n.tarea_id}>
                    <button type="button" onClick={() => onAbrir(t.id)} className="tc-dia-item">
                      <span className="block truncate text-[12.5px] text-[var(--ls-t1)]">{t.icono ?? mapa.get(t.cliente_id)?.icono ?? '•'} {t.titulo || 'Sin título'}</span>
                      <span className="block truncate text-[11px] text-[var(--ls-t4)]">{mapa.get(t.cliente_id)?.nombre} · {n.motivo === 'asignada' ? `te la asignó ${n.quien}` : 'creada'} · {hace(n.cuando)}</span>
                    </button>
                  </li>
                ) : null
              })}
            </ul>
          </section>

          <section className="tc-dia-tarjeta" aria-label="Bloc fijo">
            <h2 className="tc-seccion-titulo"><NotebookPen className="h-3.5 w-3.5" /> Bloc fijo</h2>
            <textarea value={notas} onChange={(e) => guardarNotas(e.target.value)} rows={7} maxLength={20000} placeholder="Notas que no son de un día en concreto: se quedan siempre aquí. Se guarda solo." aria-label="Anotaciones personales" className="tc-dia-texto" />
          </section>
        </aside>
      </div>
      {error && datos && <button type="button" onClick={() => setError(null)} className="tc-dia-aviso" data-tono="ambar"><X className="h-3 w-3" /> {error}</button>}
    </div>
  )
}

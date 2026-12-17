'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, History, MonitorDot, RefreshCw, Settings2, Users } from 'lucide-react'
import { Boton, CabeceraDeModulo, Pestanas, type Opcion } from '@/components/ui-ls'
import { etiquetaDeFecha, fechaDeMs, finDelDiaMs, inicioDelDiaMs, sumarDias, ZONAS, zonaValida } from '@/lib/actividad/dia'
import type { RespuestaEquipo, RespuestaPersona } from '@/lib/tracker/lectura'
import { AjustesTracker } from './AjustesTracker'
import { DiaDePersona } from './DiaDePersona'
import { EnDirecto } from './EnDirecto'

/**
 * TRACKER · LA PANTALLA. Tres vistas: «En directo» (todo el equipo), el día de una persona y los ajustes. El día va de
 * medianoche a medianoche en la ZONA elegida (Colombia, España o Dubái; se recuerda) y las horas se enseñan en esa zona.
 * Hoy se refresca solo: «En directo» cada 30 s y el día de una persona cada minuto (lo que tarda la app en mandar).
 * Todo sale de /api/tracker/panel/* (casilla «tracker»; cambiar ajustes o cerrar sesiones, solo administradores).
 */

type Vista = 'directo' | 'persona' | 'ajustes'
const CLAVE_DE_ZONA = 'tracker:zona'

export function PanelTracker({ esAdmin }: { esAdmin: boolean }) {
  const [zona, setZona] = useState('America/Bogota')
  const [fecha, setFecha] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>('directo')
  const [personaId, setPersonaId] = useState<string | null>(null)
  const [equipo, setEquipo] = useState<RespuestaEquipo | null>(null)
  const [persona, setPersona] = useState<RespuestaPersona | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [faltaMigracion, setFaltaMigracion] = useState(false)
  const turno = useRef(0)

  useEffect(() => {
    let z = ''
    try {
      z = window.localStorage.getItem(CLAVE_DE_ZONA) ?? ''
    } catch {
      // sin almacenamiento: la del navegador
    }
    if (!zonaValida(z)) z = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!zonaValida(z)) z = 'America/Bogota'
    setZona(z)
    setFecha(fechaDeMs(Date.now(), z))
    const id = new URLSearchParams(window.location.search).get('persona')
    if (id) {
      setPersonaId(id)
      setVista('persona')
    }
  }, [])

  const hoy = fecha ? fechaDeMs(Date.now(), zona) : null
  const esHoy = fecha !== null && fecha === hoy

  const cargar = useCallback(
    async (silencioso: boolean) => {
      if (!fecha || vista === 'ajustes') return
      const mio = ++turno.current
      if (!silencioso) setCargando(true)
      try {
        const rango = `desde=${inicioDelDiaMs(fecha, zona)}&hasta=${finDelDiaMs(fecha, zona)}`
        const url = vista === 'persona' && personaId ? `/api/tracker/panel/persona?id=${personaId}&${rango}` : `/api/tracker/panel?${rango}`
        const r = await fetch(url, { cache: 'no-store' })
        const j = await r.json()
        if (mio !== turno.current) return
        if (j.faltaMigracion) {
          setFaltaMigracion(true)
          return
        }
        if (!r.ok) throw new Error(j.error ?? String(r.status))
        if (vista === 'persona') setPersona(j)
        else setEquipo(j)
        setError(null)
      } catch (e) {
        if (mio === turno.current) setError(e instanceof Error ? e.message : 'No se ha podido leer el tracker')
      } finally {
        if (mio === turno.current) setCargando(false)
      }
    },
    [fecha, zona, vista, personaId]
  )

  useEffect(() => {
    void cargar(false)
  }, [cargar])

  useEffect(() => {
    if (!esHoy || vista === 'ajustes') return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar(true)
    }, vista === 'persona' ? 60_000 : 30_000)
    return () => window.clearInterval(t)
  }, [esHoy, vista, cargar])

  const abrirPersona = (id: string) => {
    setPersona(null)
    setPersonaId(id)
    setVista('persona')
    window.history.replaceState(null, '', `?persona=${id}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const volver = () => {
    setVista('directo')
    window.history.replaceState(null, '', window.location.pathname)
  }

  const PESTANAS: Opcion<Vista>[] = [
    { id: 'directo', texto: 'En directo', icono: Users },
    ...(personaId ? [{ id: 'persona' as const, texto: persona?.persona.nombre ?? 'Persona', icono: MonitorDot }] : []),
    { id: 'ajustes', texto: 'Ajustes', icono: Settings2 },
  ]

  const nombres = equipo?.personas.map((p) => ({ id: p.id, nombre: p.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) ?? []

  return (
    <div className="pb-10">
      <CabeceraDeModulo
        icono={MonitorDot}
        titulo="Tracker"
        subtitulo="La app de Windows del equipo: quién está trabajando, sus horas, su actividad y sus capturas de pantalla"
        acento="personas"
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={zona}
              onChange={(e) => {
                setZona(e.target.value)
                try {
                  window.localStorage.setItem(CLAVE_DE_ZONA, e.target.value)
                } catch {
                  // da igual
                }
              }}
              aria-label="Zona horaria"
              className="h-10 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13px] text-[var(--ls-t1)]"
            >
              {ZONAS.map((z) => (
                <option key={z.id} value={z.id}>
                  Hora de {z.nombre}
                </option>
              ))}
              {!ZONAS.some((z) => z.id === zona) && <option value={zona}>{zona}</option>}
            </select>
            <Boton icono={RefreshCw} onClick={() => void cargar(false)} cargando={cargando} disabled={vista === 'ajustes'}>
              Actualizar
            </Boton>
          </div>
        }
        debajo={
          <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <Pestanas etiqueta="Secciones del tracker" opciones={PESTANAS} valor={vista} onCambio={(v) => (v === 'directo' ? volver() : setVista(v))} acento="personas" />
            {vista !== 'ajustes' && fecha && (
              <div className="flex items-center gap-1.5">
                <Boton tamano="sm" variante="fantasma" icono={ChevronLeft} soloIcono aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))} />
                <span className="min-w-[170px] text-center text-[13px] font-semibold text-[var(--ls-t1)]">{esHoy ? `Hoy · ${etiquetaDeFecha(fecha)}` : mayuscula(etiquetaDeFecha(fecha))}</span>
                <Boton tamano="sm" variante="fantasma" icono={ChevronRight} soloIcono aria-label="Día siguiente" disabled={esHoy} onClick={() => setFecha(sumarDias(fecha, 1))} />
                {!esHoy && hoy && (
                  <Boton tamano="sm" onClick={() => setFecha(hoy)}>
                    Hoy
                  </Boton>
                )}
              </div>
            )}
          </div>
        }
      />

      {faltaMigracion ? (
        <div className="rounded-[18px] border border-[var(--ls-e-ambar)] px-5 py-4 text-[13.5px] text-[var(--ls-t2)]">
          <b className="text-[var(--ls-t1)]">El tracker aún no está preparado en la base de datos.</b> Falta lanzar la migración <code>402_tracker_escritorio.sql</code>. Hasta entonces la app de Windows guarda lo que mide y lo manda en cuanto se pueda.
        </div>
      ) : (
        <>
          {error && <p className="mb-3 rounded-[12px] border border-[var(--ls-e-rojo)] px-3 py-2 text-[13px] text-[var(--ls-e-rojo)]">{error}</p>}

          {vista === 'directo' && (equipo ? <EnDirecto datos={equipo} zona={zona} esHoy={esHoy} onPersona={abrirPersona} /> : <Cargando />)}

          {vista === 'persona' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Boton tamano="sm" variante="fantasma" icono={ArrowLeft} onClick={volver}>
                  Todo el equipo
                </Boton>
                {nombres.length > 1 && (
                  <select
                    value={personaId ?? ''}
                    onChange={(e) => abrirPersona(e.target.value)}
                    aria-label="Persona"
                    className="h-9 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13px] text-[var(--ls-t1)]"
                  >
                    {nombres.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {persona && persona.persona.id === personaId ? (
                <DiaDePersona
                  datos={persona}
                  zona={zona}
                  esHoy={esHoy}
                  esAdmin={esAdmin}
                  onCerrarEquipo={async (id) => {
                    await fetch('/api/tracker/panel/equipos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
                    await cargar(true)
                  }}
                />
              ) : (
                <Cargando />
              )}
            </div>
          )}

          {vista === 'ajustes' && <AjustesTracker esAdmin={esAdmin} />}

          <p className="mt-8 text-[12px] text-[var(--ls-t4)]">
            <History className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" />
            Lo que subía la extensión antigua (CSV) sigue en el{' '}
            <Link href="/dashboard/tracker/antiguo" className="underline hover:text-[var(--ls-t2)]">
              registro antiguo
            </Link>
            .
          </p>
        </>
      )}
    </div>
  )
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function Cargando() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[300px] animate-pulse rounded-[22px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]" />
      ))}
    </div>
  )
}

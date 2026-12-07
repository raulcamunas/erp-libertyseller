'use client'

import { useMemo, useState } from 'react'
import { Check, ListChecks, Plus, Search, Trash2 } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import type { TareaDelInforme } from '@/lib/informes-cliente/tipos'
import type { TareaCandidata } from '@/lib/informes-cliente/tareas'
import { pedir } from './comun'

const MAX = 30
const CAMPO =
  'h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13px] text-[var(--ls-t1)] outline-none focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))]'

type Carga = { fase: 'nada' } | { fase: 'cargando' } | { fase: 'error'; texto: string } | { fase: 'listo'; cliente: string | null; tareas: TareaCandidata[] }

/**
 * LAS TAREAS DEL EQUIPO EN EL INFORME (Raúl, 7 dic 2026). El gestor añade tareas de Tareas Clientes de ese cliente y las reescribe como las leería el cliente:
 * NUNCA entran solas (los títulos son internos: «Seguir el error del módulo de pedidos»…). Lo que sale en el informe es el texto de aquí.
 */
export function TareasDelInforme({ informeId, tareas, cambiar }: { informeId: string; tareas: TareaDelInforme[]; cambiar: (t: TareaDelInforme[]) => void }) {
  const [carga, setCarga] = useState<Carga>({ fase: 'nada' })
  const [busca, setBusca] = useState('')
  const elegidas = useMemo(() => new Set(tareas.map((t) => t.id)), [tareas])

  const abrir = async () => {
    setCarga({ fase: 'cargando' })
    try {
      const r = await pedir<{ cliente: string | null; tareas: TareaCandidata[] }>(`/api/informes-clientes/tareas?id=${informeId}`)
      setCarga({ fase: 'listo', ...r })
    } catch (e) {
      setCarga({ fase: 'error', texto: e instanceof Error ? e.message : 'No se han podido leer las tareas.' })
    }
  }

  const anadir = (xs: TareaCandidata[]) => {
    const nuevas = xs.filter((t) => !elegidas.has(t.id)).map((t) => ({ id: t.id, texto: t.titulo.slice(0, 200), area: t.area }))
    cambiar([...tareas, ...nuevas].slice(0, MAX))
  }

  const candidatas = carga.fase === 'listo' ? carga.tareas.filter((t) => !elegidas.has(t.id)) : []
  const q = busca.trim().toLowerCase()
  const vistas = q ? candidatas.filter((t) => `${t.titulo} ${t.area ?? ''} ${t.estado}`.toLowerCase().includes(q)) : candidatas
  const delPeriodo = candidatas.filter((t) => t.enPeriodo)
  const lleno = tareas.length >= MAX

  return (
    <div className="flex flex-col gap-2">
      <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Tareas del equipo (Tareas Clientes)</div>
      <p className="text-[12px] leading-[1.45] text-[var(--ls-t3)]">
        Solo salen las que añadas, con el texto que pongas aquí: los títulos de Tareas Clientes son internos, así que escríbelos como los leería el cliente.
      </p>

      {tareas.map((t, i) => (
        <div key={t.id} className="flex items-center gap-2 rounded-[12px] border border-[var(--ls-linea)] px-2 py-1.5">
          <Check className="h-[14px] w-[14px] shrink-0 text-[#F26212]" aria-hidden />
          <input
            value={t.texto}
            maxLength={200}
            onChange={(e) => {
              const v = e.target.value
              cambiar(tareas.map((x, k) => (k === i ? { ...x, texto: v } : x)))
            }}
            className={CAMPO}
            placeholder="Qué se ha hecho, como lo leería el cliente"
            aria-label="Texto de la tarea en el informe"
          />
          {t.area && <span className="hidden shrink-0 rounded-full bg-[var(--ls-sup2)] px-2 py-0.5 text-[11px] text-[var(--ls-t3)] sm:inline">{t.area}</span>}
          <button
            type="button"
            aria-label="Quitar del informe"
            title="Quitar del informe"
            onClick={() => cambiar(tareas.filter((_, k) => k !== i))}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
          >
            <Trash2 className="h-[14px] w-[14px]" />
          </button>
        </div>
      ))}

      {carga.fase !== 'listo' && (
        <Boton tamano="sm" variante="fantasma" icono={ListChecks} cargando={carga.fase === 'cargando'} onClick={abrir} disabled={lleno}>
          Añadir tareas de Tareas Clientes
        </Boton>
      )}
      {carga.fase === 'error' && <p className="text-[12px] text-[#C0432E]">{carga.texto}</p>}

      {carga.fase === 'listo' && carga.cliente === null && (
        <p className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] text-[var(--ls-t3)]">No hay un cliente en Tareas Clientes con el nombre de este cliente.</p>
      )}

      {carga.fase === 'listo' && carga.cliente !== null && (
        <div className="rounded-[12px] border border-dashed border-[var(--ls-linea)] p-2">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-[var(--ls-t3)]">
              {carga.cliente} · {candidatas.length === 0 ? 'no quedan tareas por añadir' : `${candidatas.length} por añadir`}
            </span>
            {delPeriodo.length > 0 && (
              <Boton tamano="sm" variante="secundario" icono={Plus} className="ml-auto" onClick={() => anadir(delPeriodo)} disabled={lleno}>
                Añadir las {delPeriodo.length} cerradas en el periodo
              </Boton>
            )}
          </div>
          {candidatas.length > 6 && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-[var(--ls-t4)]" aria-hidden />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} className={`${CAMPO} pl-8`} placeholder="Buscar tarea" aria-label="Buscar tarea" />
            </div>
          )}
          <div className="flex max-h-[300px] flex-col gap-1 overflow-y-auto">
            {vistas.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={lleno}
                onClick={() => anadir([t])}
                className="flex items-start gap-2 rounded-[9px] px-2 py-1.5 text-left hover:bg-[var(--ls-sup2)] disabled:opacity-40"
              >
                <Plus className="mt-[3px] h-[13px] w-[13px] shrink-0 text-[var(--ls-t3)]" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] leading-[1.4] text-[var(--ls-t1)]">{t.titulo}</span>
                  <span className="block text-[11px] text-[var(--ls-t4)]">
                    {[t.enPeriodo ? 'Cerrada en el periodo' : t.estado, t.area].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            ))}
            {vistas.length === 0 && candidatas.length > 0 && <p className="px-2 py-1 text-[12px] text-[var(--ls-t3)]">Ninguna tarea con «{busca}».</p>}
          </div>
        </div>
      )}
      {lleno && <p className="text-[11.5px] text-[var(--ls-t4)]">Como mucho {MAX} tareas por informe.</p>}
    </div>
  )
}

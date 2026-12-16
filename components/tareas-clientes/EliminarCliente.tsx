'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, RotateCcw, Trash2, X } from 'lucide-react'
import type { ClienteEliminado } from '@/lib/tareas-clientes/servidor'
import { BASE, pedir } from './api'

/**
 * ELIMINAR UN CLIENTE de Tareas Clientes (solo administradores, 16 dic 2026). No se borra nada: el cliente se apaga (activo = false), así que desaparece para todo el
 * equipo (inicio, barra, Todas, Mis tareas, Mi día, avisos y búsqueda) y deja de sincronizarse con Notion. Sus tareas, comentarios y archivos se quedan, y se recupera
 * tal cual desde «Clientes eliminados», al final del inicio.
 */

export function ConfirmarEliminarCliente({ nombre, icono, tareas, ocupado, onCancelar, onConfirmar }: { nombre: string; icono: string | null; tareas: number; ocupado: boolean; onCancelar: () => void; onConfirmar: () => void }) {
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => e.key === 'Escape' && !ocupado && onCancelar()
    document.addEventListener('keydown', alPulsar)
    return () => document.removeEventListener('keydown', alPulsar)
  }, [ocupado, onCancelar])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="alertdialog" aria-modal="true" aria-labelledby="tc-eliminar-titulo" onClick={() => !ocupado && onCancelar()}>
      <div className="w-full max-w-[440px] rounded-[18px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[color-mix(in_srgb,var(--ls-e-rojo)_14%,transparent)] text-[var(--ls-e-rojo)]">
            <Trash2 className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="tc-eliminar-titulo" className="text-[16px] font-semibold leading-snug text-[var(--ls-t1)]">
              ¿Eliminar {icono ? `${icono} ` : ''}«{nombre}»?
            </h2>
            <p className="mt-1.5 text-[13px] leading-[1.55] text-[var(--ls-t2)]">
              Desaparece para todo el equipo: del inicio, de la barra, de Todas, Mis tareas y Mi día, y de los avisos. Deja de sincronizarse con Notion.
            </p>
            <p className="mt-2 text-[13px] leading-[1.55] text-[var(--ls-t3)]">
              No se borra nada{tareas > 0 ? `: sus ${tareas} ${tareas === 1 ? 'tarea se queda' : 'tareas se quedan'} tal cual` : ''}. Lo puedes recuperar desde «Clientes eliminados», al final de esta página.
            </p>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onCancelar} disabled={ocupado} className="-mr-1 -mt-1 rounded-[8px] p-1 text-[var(--ls-t3)] hover:bg-[var(--ls-sup3)]">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancelar} disabled={ocupado} className="h-9 rounded-[10px] border border-[var(--ls-linea2)] px-3.5 text-[13px] font-medium text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)]">
            Cancelar
          </button>
          <button type="button" autoFocus onClick={onConfirmar} disabled={ocupado} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ls-e-rojo)] px-3.5 text-[13px] font-semibold text-white hover:brightness-110 disabled:opacity-60">
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> {ocupado ? 'Eliminando…' : 'Eliminar cliente'}
          </button>
        </div>
      </div>
    </div>
  )
}

const fechaDe = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/** Al final del inicio, para administradores: los clientes eliminados, con «Recuperar». Se lee al abrirlo (y cada vez que `version` cambia) */
export function ClientesEliminados({ version, onRecuperar }: { version: number; onRecuperar: (id: string) => Promise<void> }) {
  const [lista, setLista] = useState<ClienteEliminado[] | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [recuperando, setRecuperando] = useState<string | null>(null)

  const leer = useCallback(async () => {
    try {
      setLista((await pedir<{ clientes: ClienteEliminado[] }>(`${BASE}/clientes?eliminados=1`)).clientes)
    } catch {
      setLista([])
    }
  }, [])

  useEffect(() => {
    void leer()
  }, [leer, version])

  if (!lista || lista.length === 0) return null
  return (
    <section className="tc-ini-eliminados" aria-label="Clientes eliminados">
      <button type="button" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} className="tc-ini-eliminados-boton">
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Clientes eliminados <span className="tabular-nums text-[var(--ls-t4)]">{lista.length}</span>
        <ChevronDown className="h-3.5 w-3.5 transition-transform" style={{ rotate: abierto ? '180deg' : '0deg' }} aria-hidden />
      </button>
      {abierto && (
        <ul className="mt-2 flex flex-col gap-1.5">
          {lista.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-sup)_85%,transparent)] px-3 py-2">
              <span className="text-[18px] leading-none">{c.icono ?? '📋'}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-[var(--ls-t1)]">{c.nombre}</span>
                <span className="block truncate text-[11.5px] text-[var(--ls-t4)]">
                  {c.tareas} {c.tareas === 1 ? 'tarea' : 'tareas'}
                  {c.eliminado?.en ? ` · eliminado el ${fechaDe(c.eliminado.en)}${c.eliminado.por ? ` por ${c.eliminado.por}` : ''}` : ''}
                </span>
              </span>
              <button
                type="button"
                disabled={recuperando !== null}
                onClick={async () => {
                  setRecuperando(c.id)
                  try {
                    await onRecuperar(c.id)
                    setLista((l) => (l ?? []).filter((x) => x.id !== c.id))
                  } finally {
                    setRecuperando(null)
                  }
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] border border-[var(--ls-linea2)] px-2.5 text-[12.5px] font-medium text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {recuperando === c.id ? 'Recuperando…' : 'Recuperar'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

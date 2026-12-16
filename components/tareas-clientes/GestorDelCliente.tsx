'use client'

import { useMemo, useState, type CSSProperties, type SyntheticEvent } from 'react'
import { Check, Search, UserPlus, UserX } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { PersonaTC } from '@/lib/tareas-clientes/tipos'
import { sinAcentos } from '@/lib/tareas-clientes/busqueda'
import { Avatar, useTonoDePersona } from './AvatarTC'

/**
 * QUIÉN GESTIONA UN CLIENTE, arriba a la derecha de su tarjeta en el inicio de Tareas Clientes (16 dic 2026): su cara con un halo suave de su color y su nombre.
 *
 *   · Un administrador lo cambia pulsándolo; si no hay nadie, «Responsable» asoma al pasar por encima de la tarjeta (en móvil se ve siempre). Los demás solo lo ven.
 *   · Solo se puede elegir a quien ve el cliente (el servidor lo vuelve a comprobar).
 *   · La tarjeta entera abre el cliente y se arrastra: aquí se corta el clic, el arrastre y el Enter para que no lleguen a ella, también desde el menú
 *     (React los hace subir por el árbol aunque el menú se pinte en un portal).
 */

const parar = (e: SyntheticEvent) => e.stopPropagation()

const CAJA = '!w-[250px] !rounded-[12px] !border-[var(--ls-linea2)] !bg-[var(--ls-sup)] !p-1.5 !text-[var(--ls-t1)] shadow-[0_14px_40px_rgba(0,0,0,0.35)]'

export function GestorDelCliente({
  clienteId,
  clienteNombre,
  gestorId,
  personas,
  editable,
  onCambio,
}: {
  clienteId: string
  clienteNombre: string
  gestorId: string | null
  personas: readonly PersonaTC[]
  editable: boolean
  onCambio: (gestorId: string | null) => void
}) {
  const tonoDe = useTonoDePersona()
  const [abierto, setAbierto] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const persona = gestorId ? personas.find((p) => p.id === gestorId) : undefined
  const nombre = persona?.nombre ?? 'Sin acceso ya'
  const lista = useMemo(() => {
    const q = sinAcentos(busqueda.trim().toLowerCase())
    return personas.filter((p) => (!p.clientes || p.clientes.includes(clienteId)) && sinAcentos(p.nombre.toLowerCase()).includes(q))
  }, [personas, clienteId, busqueda])

  if (!gestorId && !editable) return null

  const contenido = gestorId ? (
    <>
      <span className="tc-gestor-cara">
        <Avatar id={gestorId} nombre={nombre} tamano={26} />
      </span>
      <span className="tc-gestor-texto">
        <small>Gestiona</small>
        <b>{nombre.split(/\s+/)[0]}</b>
      </span>
    </>
  ) : (
    <>
      <span className="tc-gestor-cara tc-gestor-cara-vacia">
        <UserPlus className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span className="tc-gestor-texto">
        <b>Responsable</b>
      </span>
    </>
  )
  const estilo = (gestorId ? { '--persona': tonoDe(gestorId) } : undefined) as CSSProperties | undefined
  const titulo = gestorId ? `Gestiona ${clienteNombre}: ${nombre}` : `Elegir quién gestiona ${clienteNombre}`

  if (!editable) {
    return (
      <span className="tc-gestor" style={estilo} title={titulo}>
        {contenido}
      </span>
    )
  }

  const elegir = (id: string | null) => {
    setAbierto(false)
    setBusqueda('')
    if (id !== gestorId) onCambio(id)
  }

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button type="button" className="tc-gestor" data-vacia={gestorId ? undefined : 'true'} style={estilo} title={titulo} aria-label={titulo} onClick={parar} onPointerDown={parar} onKeyDown={parar}>
          {contenido}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className={CAJA} onClick={parar} onPointerDown={parar} onKeyDown={parar}>
        <p className="truncate px-2 pb-1.5 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">Quién gestiona {clienteNombre}</p>
        <label className="mb-1 flex items-center gap-1.5 rounded-[7px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2">
          <Search className="h-3 w-3 text-[var(--ls-t4)]" aria-hidden />
          <input autoFocus value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar persona…" className="h-7 w-full bg-transparent text-[12.5px] outline-none placeholder:text-[var(--ls-t4)]" />
        </label>
        <div className="flex max-h-[260px] flex-col gap-px overflow-auto" role="menu">
          {lista.length === 0 && <p className="px-2 py-3 text-center text-[11.5px] text-[var(--ls-t4)]">Nadie con ese nombre que vea este cliente</p>}
          {lista.map((p) => (
            <button key={p.id} type="button" role="menuitemradio" aria-checked={p.id === gestorId} className="tc-opcion" onClick={() => elegir(p.id)}>
              <Avatar id={p.id} nombre={p.nombre} tamano={20} />
              <span className="truncate">{p.nombre}</span>
              {p.id === gestorId && <Check className="ml-auto h-3.5 w-3.5 text-[var(--ls-t3)]" aria-hidden />}
            </button>
          ))}
        </div>
        {gestorId && (
          <button type="button" className="tc-opcion mt-1 border-t border-[var(--ls-linea)] pt-1.5 text-[var(--ls-t3)]" onClick={() => elegir(null)}>
            <UserX className="h-4 w-4" aria-hidden />
            <span>Quitar el responsable</span>
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { KeyRound, Power, UserPlus, Users } from 'lucide-react'
import type { CuentaDeJugador } from '@/lib/juegos/altas-servidor'
import { haceCuanto } from './efectos'

/**
 * LAS PERSONAS DE LA SALA (migración 393), solo para Raúl y Mario: dar de alta con el correo y la contraseña que se escriben aquí (cada una tiene su
 * propio usuario, que solo ve los Juegos), cambiar la contraseña y desactivar (no puede entrar; su nivel y su colección se quedan).
 */
interface Respuesta {
  cuentas?: CuentaDeJugador[]
  disponible?: boolean
  error?: string
}

const campo = 'h-9 w-full rounded-lg border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2.5 text-sm text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] focus:border-[var(--ls-acc)]'

export function JugadoresDeLaSala({ alCambiar }: { alCambiar: () => void }) {
  const [cuentas, setCuentas] = useState<CuentaDeJugador[] | null>(null)
  const [disponible, setDisponible] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [cambiandoClave, setCambiandoClave] = useState<string | null>(null)
  const [claveNueva, setClaveNueva] = useState('')

  const aplicar = (d: Respuesta) => {
    if (d.cuentas) setCuentas(d.cuentas)
    if (typeof d.disponible === 'boolean') setDisponible(d.disponible)
  }
  const leer = useCallback(async () => {
    const r = await fetch('/api/juegos/cuentas', { cache: 'no-store' }).catch(() => null)
    if (r?.ok) aplicar((await r.json()) as Respuesta)
  }, [])
  useEffect(() => {
    void leer()
  }, [leer])

  const pedir = async (cuerpo: Record<string, unknown>, ok: string) => {
    setEnviando(true)
    try {
      const r = await fetch('/api/juegos/cuentas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).catch(() => null)
      const d = ((await r?.json().catch(() => ({}))) ?? {}) as Respuesta
      if (!r?.ok) {
        toast.error(d.error ?? 'No se ha podido.')
        return false
      }
      aplicar(d)
      toast.success(ok)
      alCambiar()
      return true
    } finally {
      setEnviando(false)
    }
  }

  const crear = async () => {
    if (await pedir({ accion: 'crear', nombre, email, clave }, `${nombre.trim()} ya puede entrar a jugar`)) {
      setNombre('')
      setEmail('')
      setClave('')
      setAbierto(false)
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
        <Users className="h-4 w-4 text-[var(--ls-acc)]" /> Jugadores de la sala
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          disabled={!disponible}
          className="ml-auto flex items-center gap-1 rounded-lg bg-[var(--ls-acc)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <UserPlus className="h-3.5 w-3.5" /> Dar de alta
        </button>
      </div>
      {!disponible && <div className="mb-2 rounded-lg bg-amber-300/15 px-2.5 py-2 text-xs text-[var(--ls-t2)]">Falta lanzar la migración 393 en Supabase para poder dar de alta.</div>}
      <p className="mb-2 text-[11px] leading-snug text-[var(--ls-t4)]">Cada persona entra con su correo y su contraseña, y solo ve los Juegos. Tiene su nivel, su colección y su banca.</p>

      {abierto && (
        <form
          className="mb-3 flex flex-col gap-2 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-2.5"
          onSubmit={(ev) => {
            ev.preventDefault()
            void crear()
          }}
        >
          <input className={campo} placeholder="Nombre en la mesa (p. ej. Laura)" value={nombre} onChange={(ev) => setNombre(ev.target.value)} maxLength={24} autoComplete="off" />
          <input className={campo} placeholder="Correo con el que entra" type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} autoComplete="off" />
          <input className={campo} placeholder="Contraseña (8 caracteres o más)" type="password" value={clave} onChange={(ev) => setClave(ev.target.value)} autoComplete="new-password" />
          <button type="submit" disabled={enviando || !nombre.trim() || !email.trim() || clave.length < 8} className="rounded-lg bg-[var(--ls-acc)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
            {enviando ? 'Creando…' : 'Crear su usuario'}
          </button>
          <p className="text-[10.5px] leading-snug text-[var(--ls-t4)]">Entra por la misma página que el ERP (app.libertyseller.com) y va directa a la sala.</p>
        </form>
      )}

      {cuentas === null ? (
        <div className="text-xs text-[var(--ls-t4)]">Cargando…</div>
      ) : cuentas.length === 0 ? (
        <div className="text-xs text-[var(--ls-t4)]">Todavía no has dado de alta a nadie.</div>
      ) : (
        <ul className="divide-y divide-[var(--ls-linea)]">
          {cuentas.map((c) => (
            <li key={c.id} className="py-2">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${c.activo ? 'bg-emerald-400' : 'bg-[var(--ls-t4)]'}`} />
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-sm font-semibold ${c.activo ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t4)] line-through'}`}>{c.nombre}</div>
                  <div className="truncate text-[11px] text-[var(--ls-t3)]">
                    {c.email} · {c.ultimoAcceso ? `entró ${haceCuanto(c.ultimoAcceso)}` : 'aún no ha entrado'}
                  </div>
                </div>
                <button
                  type="button"
                  title="Cambiar la contraseña"
                  onClick={() => {
                    setCambiandoClave((x) => (x === c.id ? null : c.id))
                    setClaveNueva('')
                  }}
                  className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  title={c.activo ? 'Desactivar (no podrá entrar; su nivel se queda)' : 'Volver a activar'}
                  onClick={() => void pedir({ accion: 'cambiar', id: c.id, activo: !c.activo }, c.activo ? `${c.nombre}, desactivada` : `${c.nombre}, activa otra vez`)}
                  className={`grid h-7 w-7 place-items-center rounded-lg border ${c.activo ? 'border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-red-500' : 'border-emerald-400/50 text-emerald-500'}`}
                >
                  <Power className="h-3.5 w-3.5" />
                </button>
              </div>
              {cambiandoClave === c.id && (
                <form
                  className="mt-2 flex gap-1.5"
                  onSubmit={(ev) => {
                    ev.preventDefault()
                    void pedir({ accion: 'cambiar', id: c.id, clave: claveNueva }, 'Contraseña cambiada').then((ok) => ok && setCambiandoClave(null))
                  }}
                >
                  <input className={campo} type="password" placeholder="Contraseña nueva" value={claveNueva} onChange={(ev) => setClaveNueva(ev.target.value)} autoComplete="new-password" />
                  <button type="submit" disabled={enviando || claveNueva.length < 8} className="shrink-0 rounded-lg bg-[var(--ls-acc)] px-3 text-xs font-semibold text-white disabled:opacity-50">
                    Cambiar
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

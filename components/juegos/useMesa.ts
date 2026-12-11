'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { avisarEnEscritorio } from '@/lib/avisos/sonido-tareas'
import { fichaDe, type JuegoId } from '@/lib/juegos/catalogo'
import type { EstadoDeMesa } from '@/lib/juegos/mesa-servidor'
import { useContraLaMaquina } from './aspecto'
import { sonar } from './sonidos'

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Una mesa de la sala de juegos desde el navegador: escucha los cambios (una pregunta que el servidor no contesta hasta que algo cambia, o a los
 * 20 s) y manda las jugadas. Cuando te toca, suena, la pestaña lo dice y, si estás en otra pestaña, sale la notificación del escritorio.
 */
export function useMesa<V>(juego: JuegoId) {
  const [e, setE] = useState<EstadoDeMesa<V> | null>(null)
  const [prohibido, setProhibido] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const version = useRef(-1)
  const maquina = useContraLaMaquina()
  const api = maquina ? `/api/juegos/${juego}?maquina=1` : `/api/juegos/${juego}`

  const aplicar = useCallback((d: EstadoDeMesa<V>) => {
    if (d.version < version.current) return
    version.current = d.version
    setE(d)
  }, [])

  useEffect(() => {
    let vivo = true
    const ctrl = new AbortController()
    ;(async () => {
      while (vivo) {
        try {
          const r = await fetch(`${api}${api.includes('?') ? '&' : '?'}v=${version.current}`, { cache: 'no-store', signal: ctrl.signal })
          if (r.status === 403) {
            setProhibido(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Esta mesa no es para ti.')
            return
          }
          if (!r.ok) throw new Error(String(r.status))
          aplicar((await r.json()) as EstadoDeMesa<V>)
        } catch {
          if (!vivo) return
          await dormir(2500)
        }
      }
    })()
    return () => {
      vivo = false
      ctrl.abort()
    }
  }, [api, aplicar])

  const hacer = useCallback(
    async (cuerpo: Record<string, unknown>) => {
      setEnviando(true)
      try {
        const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
        const d = (await r.json().catch(() => ({}))) as EstadoDeMesa<V> & { error?: string }
        if (!r.ok) {
          toast.error(d.error ?? 'No se ha podido.')
          return false
        }
        aplicar(d)
        return true
      } catch {
        toast.error('Sin conexión con la mesa.')
        return false
      } finally {
        setEnviando(false)
      }
    },
    [api, aplicar],
  )

  /** Una reacción: no bloquea los botones ni cambia nada de la partida */
  const reaccionar = useCallback(
    async (id: string) => {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'reaccion', id }) }).catch(() => null)
      if (!r) return
      const d = (await r.json().catch(() => ({}))) as EstadoDeMesa<V> & { error?: string }
      if (!r.ok) toast.error(d.error ?? 'No se ha podido.')
      else aplicar(d)
    },
    [api, aplicar],
  )

  const meToca = Boolean(e && e.turno === e.yo)
  // Pasa a tocarme (no al entrar): suena y, si no estoy mirando, notificación del escritorio
  const tocabaAntes = useRef<boolean | null>(null)
  useEffect(() => {
    if (!e) return
    const antes = tocabaAntes.current
    tocabaAntes.current = meToca
    if (antes === null || antes || !meToca) return
    sonar('turno')
    const ficha = fichaDe(juego)
    avisarEnEscritorio(`Te toca ${ficha.en}`, `${e.nombres[e.yo === 0 ? 1 : 0]} ya ha jugado.`, `/dashboard/juegos/${juego}${maquina ? '?contra=maquina' : ''}`)
  }, [meToca, e, juego, maquina])

  useEffect(() => {
    const antes = document.title
    const nombre = fichaDe(juego).nombre
    document.title = meToca ? `● Te toca · ${nombre}` : nombre
    return () => {
      document.title = antes
    }
  }, [meToca, juego])

  return { e, prohibido, enviando, hacer, reaccionar, meToca, maquina }
}

export type Mesa<V> = ReturnType<typeof useMesa<V>>

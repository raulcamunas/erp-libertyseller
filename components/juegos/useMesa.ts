'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { avisarEnEscritorio } from '@/lib/avisos/sonido-tareas'
import { fichaDe, type JuegoId } from '@/lib/juegos/catalogo'
import type { EstadoDeMesa, Unirse } from '@/lib/juegos/mesa-servidor'
import { rutaDeLaMesa } from '@/lib/juegos/claves'
import { useCualMesa } from './aspecto'
import { sonar } from './sonidos'

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Una mesa de la sala de juegos desde el navegador: escucha los cambios (una pregunta que el servidor no contesta hasta que algo cambia, o a los
 * 20 s) y manda las jugadas. Cuando te toca, suena, la pestaña lo dice y, si estás en otra pestaña, sale la notificación del escritorio.
 */
export function useMesa<V>(juego: JuegoId) {
  const [e, setE] = useState<EstadoDeMesa<V> | null>(null)
  const [prohibido, setProhibido] = useState<string | null>(null)
  /** Una sala en la que no estás sentado pero puedes entrar (abierta o te han invitado): lo que hace falta para pedir sitio */
  const [unirse, setUnirse] = useState<Unirse | null>(null)
  const [enviando, setEnviando] = useState(false)
  /** Para volver a escuchar la mesa tras sentarse (el bucle de escucha se para con un 403) */
  const [intento, setIntento] = useState(0)
  const version = useRef(-1)
  /** Lo último que ha dicho el servidor (para deshacer una jugada adelantada que no vale) */
  const delServidor = useRef<EstadoDeMesa<V> | null>(null)
  /** Con una jugada adelantada en el aire: la versión que había al mandarla (lo que llegue igual o más viejo no la pisa) */
  const enElAire = useRef<number | null>(null)
  const cual = useCualMesa()
  const maquina = Boolean(cual.maquina)
  const api = cual.mesa ? `/api/juegos/${juego}?mesa=${encodeURIComponent(cual.mesa)}` : maquina ? `/api/juegos/${juego}?maquina=1` : `/api/juegos/${juego}`

  const aplicar = useCallback((d: EstadoDeMesa<V>) => {
    if (d.version < version.current) return
    version.current = d.version
    delServidor.current = d
    if (enElAire.current !== null && d.version <= enElAire.current) return
    setE(d)
  }, [])

  useEffect(() => {
    let vivo = true
    const ctrl = new AbortController()
    ;(async () => {
      while (vivo) {
        try {
          const r = await fetch(`${api}${api.includes('?') ? '&' : '?'}v=${version.current}`, { cache: 'no-store', signal: ctrl.signal })
          if (r.status === 403 || r.status === 404 || r.status === 410) {
            const d = (await r.json().catch(() => null)) as { error?: string; unirse?: Unirse | null } | null
            setUnirse(d?.unirse ?? null)
            setProhibido(d?.error ?? 'Esta mesa no es para ti.')
            return
          }
          setProhibido(null)
          setUnirse(null)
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
  }, [api, aplicar, intento])

  /** Volver a escuchar la mesa (tras sentarte en una sala desde fuera) */
  const reintentar = useCallback(() => {
    version.current = -1
    setProhibido(null)
    setUnirse(null)
    setE(null)
    setIntento((n) => n + 1)
  }, [])

  /** Lo que contesta el servidor a una jugada que no vale: 403 con `unirse` (te has levantado) o 410 (la sala ya no está) no son errores */
  const fuera = useCallback((status: number, d: { error?: string; unirse?: Unirse | null }) => {
    if (status !== 403 && status !== 410) return false
    setUnirse(d.unirse ?? null)
    setProhibido(d.error ?? 'Ya no estás en esta mesa.')
    return true
  }, [])

  /**
   * Manda una jugada. Con `prever`, la jugada se ve YA (la carta sale, la pieza se queda donde la sueltas) sin esperar al servidor, que tarda lo que
   * tarde la red; cuando contesta manda lo suyo, y si no la acepta se deshace.
   */
  const hacer = useCallback(
    async (cuerpo: Record<string, unknown>, prever?: (v: V) => V) => {
      setEnviando(true)
      const deshacer = () => {
        if (prever && delServidor.current) setE(delServidor.current)
      }
      if (prever) {
        enElAire.current = version.current
        setE((x) => {
          if (!x?.partida) return x
          try {
            return { ...x, partida: prever(x.partida as V) }
          } catch {
            return x
          }
        })
      }
      try {
        const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
        const d = (await r.json().catch(() => ({}))) as EstadoDeMesa<V> & { error?: string; unirse?: Unirse | null }
        enElAire.current = null
        if (!r.ok) {
          deshacer()
          if (!fuera(r.status, d)) toast.error(d.error ?? 'No se ha podido.')
          return false
        }
        aplicar(d)
        return true
      } catch {
        enElAire.current = null
        deshacer()
        toast.error('Sin conexión con la mesa.')
        return false
      } finally {
        enElAire.current = null
        setEnviando(false)
      }
    },
    [api, aplicar, fuera],
  )

  /**
   * Lo que va con prisa (el ¡PUMBA!): sale al momento sin bloquear nada ni esperar a otra jugada en el aire, y lo que no valga (ya habías pulsado,
   * la carrera ya se ha cerrado) no da error: la mesa ya enseña lo que ha pasado. Devuelve si el servidor lo ha aceptado
   */
  const pulsar = useCallback(
    async (cuerpo: Record<string, unknown>) => {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), keepalive: true }).catch(() => null)
      if (!r) return false
      const d = (await r.json().catch(() => ({}))) as EstadoDeMesa<V> & { error?: string }
      if (!r.ok) return false
      aplicar(d)
      return true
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
    // Quien acaba de jugar: el de antes de mí en la mesa (en una de dos, el otro)
    const n = e.nombres.length
    const antesDeMi = n === 2 ? e.nombres[1 - e.yo] : null
    avisarEnEscritorio(`Te toca ${ficha.en}`, antesDeMi ? `${antesDeMi} ya ha jugado.` : 'Es tu turno.', rutaDeLaMesa(e.clave))
  }, [meToca, e, juego])

  useEffect(() => {
    const antes = document.title
    const nombre = fichaDe(juego).nombre
    document.title = meToca ? `● Te toca · ${nombre}` : nombre
    return () => {
      document.title = antes
    }
  }, [meToca, juego])

  return { e, prohibido, unirse, reintentar, enviando, hacer, pulsar, reaccionar, meToca, maquina }
}

export type Mesa<V> = ReturnType<typeof useMesa<V>>

'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AlertCircle, CornerDownLeft, Loader2, Plus, Search, SquareCheck, X } from 'lucide-react'
import { clientesParaElegir, clienteSugerido, fechaDelApunte, limpiarTitular, titularDeTarea } from '@/lib/tareas-clientes/apunte'
import { MAX_TEXTO_PUNTO } from '@/lib/tareas-clientes/mi-dia'
import type { ClienteTC } from '@/lib/tareas-clientes/tipos'

/**
 * LA LÍNEA DE «AÑADIR AL PLAN». Escribir y dar a Intro apunta una nota, como siempre. Si se empieza por «/» se está escribiendo una TAREA: lo escrito es su titular, Intro pregunta el
 * cliente (se busca escribiendo y se elige con las flechas) y otro Intro la crea en su tablero, con la fecha del día y quien la apunta de responsable, y la deja enlazada en el plan.
 * Esc deshace un paso cada vez: de elegir cliente al titular, y del titular a nota normal. Nunca borra lo escrito.
 */

type Paso = 'nota' | 'titular' | 'cliente'

interface EnCurso {
  id: number
  titular: string
  cliente: ClienteTC
  dia: string
  fallo: boolean
}

/** El último cliente que se eligió mientras la pestaña siga abierta: varias tareas seguidas suelen ser del mismo */
let ultimoCliente: string | null = null

const diaCorto = (dia: string): string => new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${dia}T00:00:00Z`))

export function NuevoApunte({ dia, hoy, clientes, responsable, onNota, onTarea }: {
  dia: string
  hoy: string
  clientes: readonly ClienteTC[]
  /** Quien apunta: será el responsable */
  responsable: string
  onNota: (texto: string) => void
  /** Crea la tarea en el tablero y la enlaza en el plan de `dia`. false = no se ha podido */
  onTarea: (cliente: ClienteTC, titular: string, dia: string) => Promise<boolean>
}) {
  const [paso, setPaso] = useState<Paso>('nota')
  const [texto, setTexto] = useState('')
  const [consulta, setConsulta] = useState('')
  const [marcado, setMarcado] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<EnCurso[]>([])
  const siguiente = useRef(0)
  const entrada = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const idLista = useId()

  const opciones = useMemo(() => clientesParaElegir(clientes, consulta), [clientes, consulta])
  const indice = Math.max(0, opciones.findIndex((c) => c.id === marcado))
  const elegido = opciones[indice]

  // La lista entera a la vista al abrirse, y la fila marcada siempre visible al moverse con las flechas
  useEffect(() => {
    if (paso === 'cliente') caja.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [paso])
  useEffect(() => {
    if (paso !== 'cliente' || !lista.current) return
    const fila = lista.current.querySelector<HTMLElement>('[data-activo="true"]')
    if (!fila) return
    // Solo se mueve la lista: `scrollIntoView` arrastraría también la página
    const l = lista.current
    if (fila.offsetTop < l.scrollTop) l.scrollTop = fila.offsetTop - 6
    else if (fila.offsetTop + fila.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = fila.offsetTop + fila.offsetHeight - l.clientHeight + 6
  }, [paso, elegido?.id])

  const enfocar = () => entrada.current?.focus()

  const escribir = (valor: string) => {
    if (paso === 'cliente') {
      setConsulta(valor)
      setMarcado(null)
      return
    }
    const titular = paso === 'nota' ? titularDeTarea(valor) : null
    if (titular !== null) setPaso('titular')
    setTexto(titular ?? valor)
  }

  const volverANota = () => {
    setPaso('nota')
    enfocar()
  }
  const volverAlTitular = () => {
    setPaso('titular')
    setConsulta('')
    enfocar()
  }
  const pedirCliente = () => {
    const titular = limpiarTitular(texto)
    if (!titular) return
    setTexto(titular)
    setConsulta('')
    setMarcado(clienteSugerido(titular, clientes, ultimoCliente))
    setPaso('cliente')
  }

  const lanzar = async (t: EnCurso) => {
    setEnCurso((l) => (l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? { ...x, fallo: false } : x)) : [...l, t]))
    const bien = await onTarea(t.cliente, t.titular, t.dia).catch(() => false)
    setEnCurso((l) => (bien ? l.filter((x) => x.id !== t.id) : l.map((x) => (x.id === t.id ? { ...x, fallo: true } : x))))
  }
  const crear = (cliente: ClienteTC | undefined) => {
    if (!cliente) return
    ultimoCliente = cliente.id
    siguiente.current += 1
    // Se queda listo para apuntar lo siguiente mientras esta se crea
    void lanzar({ id: siguiente.current, titular: texto, cliente, dia, fallo: false })
    setPaso('nota')
    setTexto('')
    setConsulta('')
    enfocar()
  }

  const alPulsar = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Con un acento o un emoji a medio componer, Intro es para el teclado, no para nosotros
    if (e.nativeEvent.isComposing) return
    if (paso === 'nota') {
      if (e.key === 'Enter') {
        onNota(texto)
        setTexto('')
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (paso === 'cliente') volverAlTitular()
      else volverANota()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (paso === 'cliente') crear(elegido)
      else pedirCliente()
    } else if (e.key === 'Backspace' && (paso === 'cliente' ? consulta : texto) === '') {
      e.preventDefault()
      if (paso === 'cliente') volverAlTitular()
      else volverANota()
    } else if (paso === 'cliente' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && opciones.length > 0) {
      e.preventDefault()
      const salto = e.key === 'ArrowDown' ? 1 : -1
      setMarcado(opciones[(indice + salto + opciones.length) % opciones.length].id)
    }
  }

  const fecha = fechaDelApunte(dia, hoy)

  return (
    <>
      {enCurso.map((t) => (
        <div key={t.id} className="tc-subtarea" role="status">
          {t.fallo ? <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ls-e-rojo)]" /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ls-t4)]" />}
          <span className="min-w-0 flex-1 truncate px-1.5 text-[13px] text-[var(--ls-t2)]">{t.cliente.nombre} ⇒ {t.titular}</span>
          {t.fallo ? (
            <>
              <span className="hidden text-[11.5px] text-[var(--ls-t3)] sm:inline">No se ha creado</span>
              <button type="button" onClick={() => { void lanzar(t); enfocar() }} className="tc-dia-enlace">Reintentar</button>
              <button type="button" onClick={() => { setEnCurso((l) => l.filter((x) => x.id !== t.id)); enfocar() }} aria-label={`Descartar «${t.titular}»`} className="tc-icono-boton"><X className="h-3 w-3" /></button>
            </>
          ) : (
            <span className="shrink-0 text-[11.5px] text-[var(--ls-t4)]">Creando…</span>
          )}
        </div>
      ))}

      <div ref={caja} className="tc-apunte" data-paso={paso}>
        {paso === 'cliente' && (
          <div key="titular" className="tc-apunte-linea">
            <span className="tc-apunte-ficha"><SquareCheck className="h-3 w-3" /> Tarea</span>
            <button type="button" onClick={volverAlTitular} title="Cambiar el titular" className="tc-apunte-titular">{texto}</button>
          </div>
        )}
        <div key="entrada" className="tc-apunte-linea">
          {paso === 'nota' && <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" />}
          {paso === 'titular' && <span className="tc-apunte-ficha"><SquareCheck className="h-3 w-3" /> Tarea</span>}
          {paso === 'cliente' && <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" />}
          <input
            ref={entrada}
            value={paso === 'cliente' ? consulta : texto}
            onChange={(e) => escribir(e.target.value)}
            onKeyDown={alPulsar}
            maxLength={MAX_TEXTO_PUNTO}
            autoComplete="off"
            placeholder={paso === 'nota' ? 'Añadir al plan… (Enter) · empieza por / para crear una tarea' : paso === 'titular' ? 'Titular de la tarea' : '¿En qué cliente?'}
            aria-label={paso === 'nota' ? 'Nuevo punto del plan' : paso === 'titular' ? 'Titular de la tarea' : 'Cliente de la tarea'}
            {...(paso === 'cliente' ? { role: 'combobox', 'aria-expanded': true, 'aria-controls': idLista, 'aria-activedescendant': elegido ? `${idLista}-${elegido.id}` : undefined } : {})}
            className="tc-subtarea-titulo"
          />
          {paso === 'titular' && <span className="tc-apunte-ayuda"><span><kbd>Enter</kbd> elegir cliente</span><span><kbd>Esc</kbd> es una nota</span></span>}
        </div>

        {paso === 'cliente' && (
          <>
            <div key="lista" ref={lista} id={idLista} role="listbox" aria-label="Clientes" className="tc-apunte-lista">
              {opciones.map((c) => {
                const activo = c.id === elegido?.id
                return (
                  <button key={c.id} id={`${idLista}-${c.id}`} type="button" role="option" tabIndex={-1} aria-selected={activo} data-activo={activo ? 'true' : undefined} onMouseMove={() => !activo && setMarcado(c.id)} onMouseDown={(e) => e.preventDefault()} onClick={() => crear(c)} className="tc-buscador-fila">
                    <span className="tc-buscador-icono">{c.icono ?? '•'}</span>
                    <span className="min-w-0 flex-1 truncate text-left text-[13px] text-[var(--ls-t1)]">{c.nombre}</span>
                    {activo && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" />}
                  </button>
                )
              })}
              {opciones.length === 0 && <p className="px-3 py-4 text-[12.5px] text-[var(--ls-t4)]">{clientes.length === 0 ? 'No tienes ningún cliente en el tablero.' : `Ningún cliente con «${consulta.trim()}».`}</p>}
            </div>
            <div key="pie" className="tc-apunte-pie">
              <span className="text-[var(--ls-t3)]">{fecha === hoy ? 'Hoy, ' : ''}{diaCorto(fecha)} · {responsable}</span>
              <span className="tc-apunte-ayuda"><span><kbd>↑</kbd><kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> crear</span><span><kbd>Esc</kbd> volver</span></span>
            </div>
          </>
        )}
      </div>
    </>
  )
}

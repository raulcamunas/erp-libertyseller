'use client'

import { useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { NotebookPen, Pencil, Pin, PinOff, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { Esqueleto } from '@/components/ui-ls/Esqueleto'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { CAMPO, COLOR_ESTADO } from '@/lib/estilo/denso'
import { MAX_NOTA, puedeTocarNota, type NotaCliente } from '@/lib/fba/notas-cliente'
import { AjustesReposicion } from '../comun/AjustesReposicion'
import { RecogidaUps } from '../recogida/RecogidaUps'
import { leerRespuesta } from '../comun/errores'
import type { ClienteRemesas, SesionRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { invalidarRemesas, useAgencia } from '../comun/useAgencia'

/**
 * LA FICHA DE UN CLIENTE DE REMESAS (`?vista=cliente&seccion=ficha`, 16 dic 2026, Raúl: «un apartado por cliente para poner tiempos de envío y
 * anotaciones y cosas»). Solo agencia.
 *
 *   Anotaciones          notas internas del cliente (migración 399, /api/fba/notas): escribir, fijar (salen arriba y en «Hoy»), corregir y
 *                        borrar (su autor o un admin). Ctrl/⌘ + Enter guarda.
 *   Tiempos de envío     el editor de siempre (AjustesReposicion: preparación, transporte, recepción y margen, con lo medido al lado, y lo que se
 *                        manda cada vez). Es el mismo que había en «Reponer» y en el diálogo de plazos: aquí, a la vista.
 *   Recogida UPS         sus datos para el formulario de recogida de UPS (migración 405) y, con ellos, pegar la tabla de Amazon y copiar
 *                        cada dato (22 dic 2026). La misma tarjeta sale en el paso «Lista» del pedido.
 */

const TARJETA = 'min-w-0 overflow-hidden rounded-[22px] border border-[var(--ls-linea)] shadow-[var(--ls-sombra-1)] [background:var(--ls-velo),var(--ls-sup)]'

export function FichaCliente({ sesion, cliente }: { sesion: SesionRemesas; cliente: ClienteRemesas }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="grid min-w-0 gap-4 pb-16 xl:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] xl:items-start">
        <div className="order-2 grid min-w-0 gap-4 xl:order-1">
          {/* Los tiempos: el editor de siempre, que ya es una tarjeta con su título y su total */}
          <section className="min-w-0" aria-label="Tiempos de envío">
            <AjustesReposicion clienteId={cliente.id} clienteNombre={cliente.nombre} puedeEditar={cliente.puedeEditar} alGuardar={() => invalidarRemesas(cliente.id)} />
          </section>
          <section className="min-w-0" aria-label="Recogida UPS">
            <RecogidaUps clienteId={cliente.id} clienteNombre={cliente.nombre} puedeEditar={cliente.puedeEditar} />
          </section>
        </div>

        <div className="order-1 xl:sticky xl:top-4 xl:order-2">
          <Notas sesion={sesion} cliente={cliente} />
        </div>
      </div>
    </MotionConfig>
  )
}

/* ------------------------------------------------------------------ */
/* Anotaciones                                                         */
/* ------------------------------------------------------------------ */

async function pedir(url: string, metodo: 'POST' | 'PATCH' | 'DELETE', cuerpo?: unknown) {
  try {
    const res = await fetch(url, { method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined, body: cuerpo ? JSON.stringify(cuerpo) : undefined })
    return await leerRespuesta<{ nota?: NotaCliente; ok?: boolean }>(res, 'No se ha podido guardar la anotación')
  } catch {
    return { ok: false as const, error: 'No hay conexión con el servidor: comprueba la red y vuelve a probar.', estado: 0 }
  }
}

function Notas({ sesion, cliente }: { sesion: SesionRemesas; cliente: ClienteRemesas }) {
  const url = `/api/fba/notas?cliente=${cliente.id}`
  const r = useAgencia<{ notas: NotaCliente[]; migracion399: boolean }>(url, { que: 'No se han podido leer las anotaciones' })
  const notas = r.datos?.notas ?? []
  const sinMigracion = r.datos?.migracion399 === false
  const puedeEscribir = cliente.puedeEditar && !sinMigracion
  const [texto, setTexto] = useState('')
  const [fijar, setFijar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [editando, setEditando] = useState<{ id: string; texto: string } | null>(null)

  const refrescar = () => {
    invalidarRemesas(cliente.id)
    void r.recargar()
  }

  async function guardar() {
    const t = texto.trim()
    if (!t || guardando) return
    setGuardando(true)
    const x = await pedir('/api/fba/notas', 'POST', { cliente: cliente.id, texto: t, fijada: fijar })
    setGuardando(false)
    if (!x.ok) return void toast.error(x.error)
    setTexto('')
    setFijar(false)
    refrescar()
  }

  async function cambiar(id: string, cambios: { texto?: string; fijada?: boolean }) {
    const x = await pedir('/api/fba/notas', 'PATCH', { id, ...cambios })
    if (!x.ok) return void toast.error(x.error)
    if (cambios.texto !== undefined) setEditando(null)
    refrescar()
  }

  async function borrar(id: string) {
    if (!window.confirm('¿Borrar esta anotación? No se puede deshacer.')) return
    const x = await pedir(`/api/fba/notas?id=${id}`, 'DELETE')
    if (!x.ok) return void toast.error(x.error)
    refrescar()
  }

  return (
    <section className={TARJETA} aria-label="Anotaciones del cliente">
      <div className="flex items-start gap-3 border-b border-[var(--ls-linea)] px-4 py-4 sm:px-5" style={{ background: `radial-gradient(420px 140px at 0% 0%, ${mezcla(COLOR_ESTADO.ambar, 10)}, transparent 70%)` }}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px]" style={{ background: mezcla(COLOR_ESTADO.ambar, 16), color: COLOR_ESTADO.ambar, boxShadow: `inset 0 0 0 1px ${mezcla(COLOR_ESTADO.ambar, 24)}` }}>
          <NotebookPen className="h-[17px] w-[17px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-[15.5px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">Anotaciones</h3>
          <p className="mt-0.5 text-[12px] leading-[1.45] text-[var(--ls-t3)]">Lo que hay que saber de {cliente.nombre} al preparar un envío. Solo las ve la agencia. Las fijadas salen en «Hoy».</p>
        </div>
      </div>

      {sinMigracion && (
        <p className="mx-4 mt-3 rounded-[10px] px-3 py-2 text-[12px] sm:mx-5" style={{ background: mezcla(COLOR_ESTADO.ambar, 10), color: 'var(--ls-t2)' }}>
          Falta lanzar la migración 399 en Supabase: hasta entonces no se pueden guardar anotaciones.
        </p>
      )}

      {puedeEscribir && (
        <div className="px-4 pt-3 sm:px-5">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value.slice(0, MAX_NOTA))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void guardar()
              }
            }}
            rows={3}
            placeholder="Ej.: envía solo los martes · cajas de 60×40 como mucho · avisar a Juan antes de mandar"
            className={cx(CAMPO.input, 'h-auto min-h-[84px] resize-y rounded-[10px] py-2 text-[13px] leading-[1.5]')}
            aria-label="Nueva anotación"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer select-none items-center gap-1.5 text-[12px] text-[var(--ls-t2)]">
              <input type="checkbox" checked={fijar} onChange={(e) => setFijar(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--ls-mod-remesas)]" />
              Fijar arriba
            </label>
            <Boton variante="primario" tamano="sm" icono={Send} onClick={() => void guardar()} cargando={guardando} disabled={!texto.trim()} title="También con Ctrl/⌘ + Enter">
              Guardar
            </Boton>
          </div>
        </div>
      )}

      <div className="px-2 pb-3 pt-3 sm:px-3">
        {r.cargando && !r.datos ? (
          <div className="space-y-2 px-2">
            <Esqueleto className="h-14 w-full" />
            <Esqueleto className="h-14 w-full" />
          </div>
        ) : r.error ? (
          <p className="px-2 text-[12.5px] text-[var(--ls-e-rojo)]">{r.error}</p>
        ) : notas.length === 0 ? (
          !sinMigracion && <p className="px-2 py-4 text-center text-[12.5px] text-[var(--ls-t4)]">Todavía no hay anotaciones de este cliente.</p>
        ) : (
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {notas.map((n) => {
                const mia = puedeTocarNota(n, sesion.usuarioId, sesion.esAdmin)
                const esta = editando?.id === n.id
                return (
                  <motion.li
                    key={n.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="group rounded-[12px] border px-3 py-2.5"
                    style={n.fijada ? { borderColor: mezcla(COLOR_ESTADO.ambar, 38), background: mezcla(COLOR_ESTADO.ambar, 7) } : { borderColor: 'var(--ls-linea)', background: 'var(--ls-sup2)' }}
                  >
                    {esta ? (
                      <>
                        <textarea
                          value={editando.texto}
                          onChange={(e) => setEditando({ id: n.id, texto: e.target.value.slice(0, MAX_NOTA) })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void cambiar(n.id, { texto: editando.texto })
                            if (e.key === 'Escape') setEditando(null)
                          }}
                          autoFocus
                          rows={3}
                          className={cx(CAMPO.input, 'h-auto resize-y rounded-[10px] py-2 text-[13px] leading-[1.5]')}
                          aria-label="Corregir la anotación"
                        />
                        <div className="mt-2 flex justify-end gap-2">
                          <Boton variante="fantasma" tamano="sm" icono={X} onClick={() => setEditando(null)}>
                            Cancelar
                          </Boton>
                          <Boton variante="primario" tamano="sm" onClick={() => void cambiar(n.id, { texto: editando.texto })} disabled={!editando.texto.trim()}>
                            Guardar
                          </Boton>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="whitespace-pre-line break-words text-[13px] leading-[1.5] text-[var(--ls-t1)]">
                          {n.fijada && <Pin className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" style={{ color: COLOR_ESTADO.ambar }} aria-label="Fijada" />}
                          {n.texto}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-[11px] text-[var(--ls-t4)]">
                            {n.autorNombre ?? 'Alguien del equipo'} · {haceCuanto(n.creadaAt)}
                            {n.editadaAt && ' · corregida'}
                          </span>
                          {cliente.puedeEditar && (
                            <span className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                              <BotonIcono titulo={n.fijada ? 'Quitar de arriba' : 'Fijar arriba'} onClick={() => void cambiar(n.id, { fijada: !n.fijada })}>
                                {n.fijada ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                              </BotonIcono>
                              {mia && (
                                <>
                                  <BotonIcono titulo="Corregir" onClick={() => setEditando({ id: n.id, texto: n.texto })}>
                                    <Pencil className="h-3.5 w-3.5" />
                                  </BotonIcono>
                                  <BotonIcono titulo="Borrar" peligro onClick={() => void borrar(n.id)}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </BotonIcono>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  )
}

function BotonIcono({ titulo, onClick, peligro = false, children }: { titulo: string; onClick: () => void; peligro?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={titulo}
      aria-label={titulo}
      className={cx('grid h-7 w-7 place-items-center rounded-md text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup)]', peligro ? 'hover:text-[var(--ls-e-rojo)]' : 'hover:text-[var(--ls-t1)]')}
    >
      {children}
    </button>
  )
}

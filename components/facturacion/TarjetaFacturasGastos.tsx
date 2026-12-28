'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { AlertCircle, Camera, Check, CheckCircle2, ChevronDown, ExternalLink, Loader2, Paperclip, RefreshCw, X } from 'lucide-react'
import { BOTON, COLOR_ESTADO, TARJETA, TEXTO } from '@/lib/estilo/denso'
import { nombreDelGasto } from '@/lib/facturacion/facturas-gastos'
import { ACEPTA_FACTURA, prepararFactura } from '@/lib/facturacion/foto-factura'
import { CabeceraDeTarjeta, dinero, pedir } from './comun'

/**
 * LAS FACTURAS DE LOS GASTOS (Raúl, 28 dic 2026; rehecha sencilla el mismo día).
 *
 * Arriba, cuántos gastos de los últimos 60 días tienen ya su factura. Debajo, las facturas de Gmail que esperan un sí (con su gasto ya
 * propuesto cuando se sabe), y la lista de los gastos a los que les falta: un botón por fila, o arrastrar el PDF encima. Los que ya la
 * tienen van plegados al final. Cada mañana el ERP adjunta solo lo que llega a business@; aquí se sube lo demás (en el móvil, con la cámara).
 */

interface Gasto {
  id: string
  fecha: string
  total: number
  moneda: string
  cuenta: string
  concepto: string
  tieneFactura: boolean
  nombreFactura: string | null
  origen: { origen: string; proveedor: string | null; nombre: string } | null
}

interface Pendiente {
  gmail_id: string
  adjunto_nombre: string
  adjunto_parte: string | null
  proveedor: string | null
  fecha: string | null
  importe: number | null
  moneda: string | null
  estado: 'sin_gasto' | 'revisar'
  motivo: string | null
  /** En «revisar», el gasto que seguramente es */
  expense_id: string | null
}

interface Datos {
  gastos: Gasto[]
  pendientes: Pendiente[]
  faltaMigracion: boolean
  gmail: boolean
  ultimaPasada: { iniciado_at: string; ok: boolean | null } | null
}

const NARANJA = '#F26212'
const PRIMEROS = 6
const FECHA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })

const fechaBonita = (iso: string | null) => (iso ? FECHA.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)).replace('.', '') : '')
const diasEntre = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000

function haceCuanto(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 60) return `hace ${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  return h < 24 ? `hace ${h} h` : `el ${fechaBonita(iso)}`
}

function Inicial({ nombre }: { nombre: string }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[11.5px] font-semibold text-[var(--ls-t2)]">
      {(/[\p{L}\d]/u.exec(nombre)?.[0] ?? '·').toUpperCase()}
    </span>
  )
}

function Rotulo({ children }: { children: ReactNode }) {
  return <p className={`px-3 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.06em] ${TEXTO.t4}`}>{children}</p>
}

export function TarjetaFacturasGastos({ indice = 4, refresco = 0 }: { indice?: number; refresco?: number }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [verTodas, setVerTodas] = useState(false)
  const [verHechas, setVerHechas] = useState(false)
  const [encima, setEncima] = useState<string | null>(null)
  const fichero = useRef<HTMLInputElement>(null)
  const destino = useRef<string | null>(null)

  const traer = useCallback(async () => {
    try {
      setDatos(await pedir<Datos>('/api/facturacion/gastos'))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se han podido leer los gastos')
    }
  }, [])

  useEffect(() => {
    void traer()
  }, [traer, refresco])

  const faltan = useMemo(() => datos?.gastos.filter((g) => !g.tieneFactura) ?? [], [datos])
  const hechas = useMemo(() => datos?.gastos.filter((g) => g.tieneFactura) ?? [], [datos])
  const total = datos?.gastos.length ?? 0
  const pct = total > 0 ? Math.round((hechas.length / total) * 100) : 100

  async function buscar() {
    setOcupado('buscar')
    try {
      const r = await pedir<{ adjuntadas: unknown[] }>('/api/facturacion/gastos', { metodo: 'POST', cuerpo: { accion: 'buscar' } })
      const n = r.adjuntadas.length
      toast.success(n > 0 ? `${n} ${n === 1 ? 'factura adjuntada' : 'facturas adjuntadas'} desde Gmail` : 'No hay facturas nuevas en Gmail')
      await traer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido buscar en Gmail')
    } finally {
      setOcupado(null)
    }
  }

  function elegirFichero(gastoId: string) {
    destino.current = gastoId
    fichero.current?.click()
  }

  async function subir(f: File, gastoId: string) {
    setOcupado(gastoId)
    try {
      const forma = new FormData()
      forma.append('gasto', gastoId)
      // Una foto del móvil se reduce y pasa a JPEG antes de subirla
      forma.append('fichero', await prepararFactura(f))
      const res = await fetch('/api/facturacion/gastos', { method: 'POST', body: forma })
      const r = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) throw new Error(r?.error ?? `Error ${res.status}`)
      toast.success('Factura adjuntada en Zoho')
      await traer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido subir la factura')
    } finally {
      setOcupado(null)
    }
  }

  async function accion(cuerpo: { accion: 'asignar' | 'descartar'; correo: string; gasto?: string }) {
    setOcupado(cuerpo.correo)
    try {
      await pedir('/api/facturacion/gastos', { metodo: 'POST', cuerpo })
      toast.success(cuerpo.accion === 'asignar' ? 'Factura adjuntada en Zoho' : 'Factura descartada')
      await traer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido hacer')
    } finally {
      setOcupado(null)
    }
  }

  // Arrastrar un PDF o una foto encima de un gasto
  const arrastre = (gastoId: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      setEncima(gastoId)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEncima(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setEncima(null)
      const f = e.dataTransfer.files?.[0]
      if (f && ocupado === null) void subir(f, gastoId)
    },
  })

  const visibles = verTodas ? faltan : faltan.slice(0, PRIMEROS)

  return (
    <section className={`${TARJETA.base} fac-entra overflow-hidden`} style={{ '--d': indice } as CSSProperties}>
      <CabeceraDeTarjeta
        tono="cian"
        icono={Paperclip}
        titulo="Facturas de los gastos"
        derecha={
          datos?.gmail && !datos.faltaMigracion ? (
            <button
              type="button"
              disabled={ocupado !== null}
              onClick={() => void buscar()}
              className={`flex items-center gap-1.5 text-[11.5px] ${TEXTO.t3} hover:text-[var(--ls-t1)] disabled:opacity-50`}
              title={datos.ultimaPasada ? `Gmail revisado ${haceCuanto(datos.ultimaPasada.iniciado_at)}` : 'Buscar las facturas en el Gmail de business@'}
            >
              <RefreshCw className={`h-3 w-3 ${ocupado === 'buscar' ? 'animate-spin' : ''}`} />
              Buscar en Gmail
            </button>
          ) : null
        }
      />
      <input
        ref={fichero}
        type="file"
        accept={ACEPTA_FACTURA}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          const gastoId = destino.current
          destino.current = null
          if (f && gastoId) void subir(f, gastoId)
        }}
      />

      {error ? (
        <p className="px-3 py-4 text-[12px]" style={{ color: COLOR_ESTADO.rojo }}>
          {error}
        </p>
      ) : !datos ? (
        <p className={`flex items-center gap-2 px-3 py-4 text-[12px] ${TEXTO.t3}`}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Leyendo los gastos de Zoho…
        </p>
      ) : (
        <>
          {/* Cuántos tienen ya su factura */}
          <div className="px-3 pb-1 pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className={`text-[13px] ${TEXTO.t2}`}>
                <span className={`font-semibold ${TEXTO.t1}`}>{hechas.length}</span> de {total} gastos con factura
              </p>
              <span className={`text-[11px] ${TEXTO.t4}`}>Últimos 60 días</span>
            </div>
            <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-[var(--ls-sup3)]">
              <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: pct === 100 ? COLOR_ESTADO.verde : NARANJA }} />
            </div>
          </div>

          {datos.faltaMigracion && (
            <p className={`mx-3 mt-2 flex items-center gap-1.5 text-[11.5px] ${TEXTO.t3}`}>
              <AlertCircle className="h-3 w-3 shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
              Falta lanzar la migración 409: hasta entonces no busca en Gmail.
            </p>
          )}

          {datos.pendientes.length > 0 && (
            <>
              <Rotulo>De Gmail, por confirmar</Rotulo>
              <ul>
                {datos.pendientes.map((p) => (
                  <FilaDeGmail key={p.gmail_id} p={p} gastos={faltan} ocupado={ocupado} onAccion={(c) => void accion(c)} />
                ))}
              </ul>
            </>
          )}

          {faltan.length > 0 ? (
            <>
              <Rotulo>Les falta la factura · {faltan.length}</Rotulo>
              <ul>
                {visibles.map((g) => {
                  const nombre = nombreDelGasto(g.concepto)
                  return (
                    <li
                      key={g.id}
                      {...arrastre(g.id)}
                      className={`flex items-center gap-3 border-t border-[var(--ls-linea)] px-3 py-2 first:border-t-0 ${
                        encima === g.id ? 'bg-[var(--ls-sup2)] outline-dashed outline-1 -outline-offset-2 outline-[var(--ls-acc)]' : 'hover:bg-[var(--ls-sup2)]'
                      }`}
                    >
                      <Inicial nombre={nombre} />
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[12.5px] font-medium ${TEXTO.t1}`} title={g.concepto}>
                          {nombre}
                        </span>
                        <span className={`block truncate text-[11px] ${TEXTO.t4}`}>
                          {fechaBonita(g.fecha)}
                          <span className="max-sm:hidden"> · {g.cuenta}</span>
                        </span>
                      </span>
                      <span className={`shrink-0 text-[12.5px] tabular-nums ${TEXTO.t1}`}>{dinero(g.total, g.moneda)}</span>
                      <button type="button" disabled={ocupado !== null} onClick={() => elegirFichero(g.id)} className={`${BOTON.base} ${BOTON.secundario} shrink-0`}>
                        {ocupado === g.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <Paperclip className="h-3 w-3 max-sm:hidden" />
                            <Camera className="h-3 w-3 sm:hidden" />
                          </>
                        )}
                        Adjuntar
                      </button>
                    </li>
                  )
                })}
              </ul>
              {faltan.length > PRIMEROS && (
                <button type="button" onClick={() => setVerTodas((v) => !v)} className={`w-full border-t border-[var(--ls-linea)] px-3 py-2 text-left text-[12px] ${TEXTO.t3} hover:text-[var(--ls-t1)]`}>
                  {verTodas ? 'Ver menos' : `Ver los ${faltan.length - PRIMEROS} restantes`}
                </button>
              )}
            </>
          ) : (
            <p className={`flex items-center gap-2 px-3 py-4 text-[12.5px] ${TEXTO.t2}`}>
              <CheckCircle2 className="h-4 w-4" style={{ color: COLOR_ESTADO.verde }} />
              {total > 0 ? 'Todos los gastos tienen su factura.' : 'No hay gastos en los últimos 60 días.'}
            </p>
          )}

          {hechas.length > 0 && (
            <div className="border-t border-[var(--ls-linea)]">
              <button type="button" onClick={() => setVerHechas((v) => !v)} className={`flex w-full items-center gap-2 px-3 py-2 text-[12px] ${TEXTO.t3} hover:text-[var(--ls-t1)]`}>
                <CheckCircle2 className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.verde }} />
                {hechas.length} con factura
                <ChevronDown className={`ml-auto h-3.5 w-3.5 transition-transform ${verHechas ? 'rotate-180' : ''}`} />
              </button>
              {verHechas && (
                <ul className="pb-1">
                  {hechas.map((g) => (
                    <li key={g.id} className="flex items-center gap-3 px-3 py-1.5">
                      <span className={`min-w-0 flex-1 truncate text-[12px] ${TEXTO.t2}`} title={g.concepto}>
                        {nombreDelGasto(g.concepto)} <span className={TEXTO.t4}>· {fechaBonita(g.fecha)}</span>
                      </span>
                      <span className={`shrink-0 text-[11px] max-sm:hidden ${TEXTO.t4}`}>{g.origen?.origen === 'gmail' ? 'De Gmail' : g.origen?.origen === 'manual' ? 'Subida a mano' : 'En Zoho'}</span>
                      <span className={`shrink-0 text-[12px] tabular-nums ${TEXTO.t2}`}>{dinero(g.total, g.moneda)}</span>
                      <a href={`/api/facturacion/gastos?ver=${encodeURIComponent(g.id)}`} target="_blank" rel="noreferrer" className={`flex shrink-0 items-center gap-1 text-[11.5px] ${TEXTO.t3} hover:text-[var(--ls-t1)]`} title={g.nombreFactura ?? 'Ver la factura'}>
                        Ver <ExternalLink className="h-3 w-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <p className={`border-t border-[var(--ls-linea)] px-3 py-2 text-[11px] leading-[1.5] ${TEXTO.t4}`}>
            Sellerboard, Google, Claude, Rinkel y los recibos de Stripe llegan solos cada mañana desde Gmail.
            <span className="max-sm:hidden"> Para el resto, arrastra el PDF encima del gasto.</span>
            <span className="sm:hidden"> Para el resto, «Adjuntar» abre la cámara.</span>
          </p>
        </>
      )}
    </section>
  )
}

function FilaDeGmail({
  p,
  gastos,
  ocupado,
  onAccion,
}: {
  p: Pendiente
  gastos: Gasto[]
  ocupado: string | null
  onAccion: (c: { accion: 'asignar' | 'descartar'; correo: string; gasto?: string }) => void
}) {
  // Primero los gastos de fecha más cercana a la factura; el propuesto, ya elegido
  const opciones = useMemo(() => (p.fecha ? [...gastos].sort((a, b) => diasEntre(a.fecha, p.fecha!) - diasEntre(b.fecha, p.fecha!)) : gastos).slice(0, 30), [gastos, p.fecha])
  const propuesto = p.expense_id && opciones.some((g) => g.id === p.expense_id) ? p.expense_id : ''
  const [gasto, setGasto] = useState(propuesto)
  const elegido = opciones.find((g) => g.id === gasto) ?? null
  const nombre = p.proveedor ?? 'Proveedor'
  const enlace = p.adjunto_parte ? `/api/facturacion/gastos?correo=${encodeURIComponent(p.gmail_id)}&parte=${encodeURIComponent(p.adjunto_parte)}` : null

  return (
    <li className="flex items-center gap-3 border-t border-[var(--ls-linea)] px-3 py-2 first:border-t-0">
      <Inicial nombre={nombre} />
      <span className="min-w-0 flex-1">
        <span className={`flex items-center gap-1.5 text-[12.5px] font-medium ${TEXTO.t1}`}>
          <span className="truncate">
            {nombre} · {fechaBonita(p.fecha)}
            {p.importe ? ` · ${dinero(p.importe, p.moneda ?? 'USD')}` : ''}
          </span>
          {enlace && (
            <a href={enlace} target="_blank" rel="noreferrer" className={`shrink-0 ${TEXTO.t4} hover:text-[var(--ls-t1)]`} title={`Ver ${p.adjunto_nombre}`}>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </span>
        {/* El texto se ve pequeño; encima va el desplegable de verdad, invisible y a 16 px (así el iPhone no amplía la pantalla al tocarlo) */}
        <span className={`relative mt-0.5 flex max-w-[300px] items-center gap-1 text-[11.5px] ${gasto ? TEXTO.t2 : TEXTO.t4} hover:text-[var(--ls-t1)]`}>
          <span className="truncate">{elegido ? `Va con: ${nombreDelGasto(elegido.concepto)} · ${fechaBonita(elegido.fecha)} · ${dinero(elegido.total, elegido.moneda)}` : p.estado === 'sin_gasto' ? 'Aún no hay su gasto · elegir otro' : 'Elegir el gasto'}</span>
          <ChevronDown className="h-3 w-3 shrink-0" />
          <select value={gasto} onChange={(e) => setGasto(e.target.value)} aria-label="Gasto al que adjuntarla" className="absolute inset-0 h-full w-full cursor-pointer text-[16px] opacity-0">
            <option value="">Elegir el gasto…</option>
            {opciones.map((g) => (
              <option key={g.id} value={g.id}>
                {nombreDelGasto(g.concepto)} · {fechaBonita(g.fecha)} · {dinero(g.total, g.moneda)}
              </option>
            ))}
          </select>
        </span>
      </span>
      <button type="button" disabled={!gasto || ocupado !== null} onClick={() => onAccion({ accion: 'asignar', correo: p.gmail_id, gasto })} className={`${BOTON.base} ${BOTON.secundario} shrink-0`} aria-label="Adjuntar" title="Adjuntar a ese gasto">
        {ocupado === p.gmail_id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
        <span className="max-sm:hidden">Adjuntar</span>
      </button>
      <button
        type="button"
        disabled={ocupado !== null}
        onClick={() => onAccion({ accion: 'descartar', correo: p.gmail_id })}
        className={`shrink-0 rounded-[6px] p-1 ${TEXTO.t4} hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)] disabled:opacity-45`}
        title="Descartar: no es de ningún gasto nuestro"
        aria-label="Descartar"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  )
}

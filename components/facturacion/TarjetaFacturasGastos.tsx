'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, ExternalLink, Loader2, Mail, Paperclip, RefreshCw, Upload, X } from 'lucide-react'
import { BOTON, CAMPO, COLOR_ESTADO, TABLA, TARJETA, TEXTO, TIPO } from '@/lib/estilo/denso'
import { CabeceraDeTarjeta, dinero, fechaCorta, pedir, tonoComoEstilo } from './comun'

/**
 * LAS FACTURAS DE LOS GASTOS (Raúl, 28 dic 2026).
 *
 * Los gastos de los últimos 60 días que llevan factura de proveedor (no los sueldos ni las comisiones del banco), con la suya si ya la
 * tienen en Zoho. Cada mañana el ERP busca en el Gmail de business@ las facturas en PDF y las adjunta solo; aquí se sube a mano lo que no
 * llega por correo (Helium 10, Keepa, Supabase…) y se decide qué hacer con las facturas de Gmail que no han casado solas.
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
  asunto: string | null
  fecha: string | null
  importe: number | null
  moneda: string | null
  estado: 'sin_gasto' | 'revisar'
  motivo: string | null
}

interface Datos {
  gastos: Gasto[]
  pendientes: Pendiente[]
  faltaMigracion: boolean
  gmail: boolean
  ultimaPasada: { iniciado_at: string; ok: boolean | null } | null
}

const diasEntre = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000

function haceCuanto(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (min < 60) return `hace ${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  return `el ${fechaCorta(iso.slice(0, 10))}`
}

export function TarjetaFacturasGastos({ indice = 4, refresco = 0 }: { indice?: number; refresco?: number }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [verTodos, setVerTodos] = useState(false)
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
  const visibles = useMemo(() => (verTodos ? (datos?.gastos ?? []) : faltan.length > 0 ? faltan : (datos?.gastos ?? []).slice(0, 8)), [datos, faltan, verTodos])

  async function buscar() {
    setOcupado('buscar')
    try {
      const r = await pedir<{ adjuntadas: unknown[]; sinGasto: number; revisar: number }>('/api/facturacion/gastos', { metodo: 'POST', cuerpo: { accion: 'buscar' } })
      const n = r.adjuntadas.length
      toast.success(n > 0 ? `${n} ${n === 1 ? 'factura adjuntada' : 'facturas adjuntadas'} desde Gmail` : 'No hay facturas nuevas que adjuntar')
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

  async function subir(f: File) {
    const gastoId = destino.current
    if (!gastoId) return
    setOcupado(gastoId)
    try {
      const forma = new FormData()
      forma.append('gasto', gastoId)
      forma.append('fichero', f)
      const res = await fetch('/api/facturacion/gastos', { method: 'POST', body: forma })
      const r = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) throw new Error(r?.error ?? `Error ${res.status}`)
      toast.success('Factura adjuntada al gasto en Zoho')
      await traer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido subir la factura')
    } finally {
      setOcupado(null)
      destino.current = null
    }
  }

  async function accion(cuerpo: { accion: 'asignar' | 'descartar'; correo: string; gasto?: string }) {
    setOcupado(cuerpo.correo)
    try {
      await pedir('/api/facturacion/gastos', { metodo: 'POST', cuerpo })
      toast.success(cuerpo.accion === 'asignar' ? 'Factura adjuntada al gasto en Zoho' : 'Factura descartada')
      await traer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido hacer')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section className={`${TARJETA.base} fac-entra overflow-hidden`} style={{ '--d': indice } as CSSProperties}>
      <CabeceraDeTarjeta
        tono="cian"
        icono={Paperclip}
        titulo="Facturas de los gastos"
        cantidad={datos ? faltan.length : undefined}
        derecha={
          <>
            {datos?.ultimaPasada && (
              <span className={`hidden text-[11px] sm:inline ${TEXTO.t4}`} title="El ERP busca en Gmail cada mañana">
                Gmail revisado {haceCuanto(datos.ultimaPasada.iniciado_at)}
              </span>
            )}
            <button type="button" disabled={ocupado !== null || !datos?.gmail || datos.faltaMigracion} onClick={() => void buscar()} className={`${BOTON.base} ${BOTON.secundario}`} title="Buscar ahora en el Gmail de business@ las facturas de los proveedores">
              <RefreshCw className={`h-3 w-3 ${ocupado === 'buscar' ? 'animate-spin' : ''}`} />
              Buscar en Gmail
            </button>
          </>
        }
      />
      <input
        ref={fichero}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void subir(f)
        }}
      />

      {error ? (
        <p className={`${TARJETA.cuerpo} ${TIPO.s}`} style={{ color: COLOR_ESTADO.rojo }}>
          {error}
        </p>
      ) : !datos ? (
        <p className={`flex items-center gap-2 ${TARJETA.cuerpo} ${TIPO.s} ${TEXTO.t3}`}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Leyendo los gastos de Zoho…
        </p>
      ) : (
        <>
          {datos.faltaMigracion && (
            <p className={`${TARJETA.cuerpo} ${TIPO.s}`} style={{ color: COLOR_ESTADO.ambar }}>
              Falta lanzar la migración 409 en Supabase: hasta entonces se pueden subir facturas a mano, pero el ERP no las busca en Gmail.
            </p>
          )}

          {faltan.length === 0 && !verTodos && (
            <p className={`flex items-center gap-2 border-b border-[var(--ls-linea)] ${TARJETA.cuerpo} ${TIPO.s} ${TEXTO.t3}`}>
              <CheckCircle2 className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.verde }} /> Todos los gastos de los últimos 60 días tienen su factura.
            </p>
          )}

          {visibles.length > 0 && (
            <div className="overflow-x-auto">
              <table className={TABLA.tabla}>
                <thead>
                  <tr>
                    <th className={TABLA.cabecera}>Gasto</th>
                    <th className={`${TABLA.cabecera} max-sm:hidden`}>Fecha</th>
                    <th className={`${TABLA.cabecera} ${TABLA.derecha}`}>Importe</th>
                    <th className={TABLA.cabecera}>Factura</th>
                    <th className={`${TABLA.cabecera} max-sm:hidden`} />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((g, i) => (
                    <tr key={g.id} className={`fac-fila ${TABLA.fila}`} style={{ ...tonoComoEstilo(g.tieneFactura ? 'verde' : 'ambar'), '--i': i } as CSSProperties}>
                      <td className={TABLA.celda}>
                        <span className="flex min-w-0 flex-col">
                          <span className={`${TABLA.corta} max-w-[230px] max-sm:max-w-[125px] ${TEXTO.t1}`} title={g.concepto}>
                            {g.concepto || '—'}
                          </span>
                          <span className={`${TABLA.corta} max-w-[230px] text-[11px] max-sm:max-w-[125px] ${TEXTO.t4}`} title={g.cuenta}>
                            <span className="sm:hidden">{fechaCorta(g.fecha)} · </span>
                            {g.cuenta}
                          </span>
                        </span>
                      </td>
                      <td className={`${TABLA.celda} max-sm:hidden`}>{fechaCorta(g.fecha)}</td>
                      <td className={`${TABLA.celda} ${TABLA.numero} ${TEXTO.t1}`}>{dinero(g.total, g.moneda)}</td>
                      <td className={TABLA.celda}>
                        {g.tieneFactura ? (
                          <a href={`/api/facturacion/gastos?ver=${encodeURIComponent(g.id)}`} target="_blank" rel="noreferrer" className="inline-flex max-w-[220px] items-center gap-1.5 hover:underline" title={g.nombreFactura ?? 'Ver la factura'}>
                            <CheckCircle2 className="h-3 w-3 shrink-0" style={{ color: COLOR_ESTADO.verde }} />
                            <span className={`truncate ${TEXTO.t2}`}>{g.origen?.origen === 'gmail' ? `De Gmail · ${g.origen.proveedor ?? ''}` : g.origen?.origen === 'manual' ? 'Subida a mano' : (g.nombreFactura ?? 'Adjunta')}</span>
                            <ExternalLink className={`h-3 w-3 shrink-0 ${TEXTO.t4}`} />
                          </a>
                        ) : (
                          <>
                            <span className="text-[12px] font-medium max-sm:hidden" style={{ color: COLOR_ESTADO.ambar }}>
                              Falta
                            </span>
                            {/* En el móvil no cabe la última columna: «Falta» es el botón de subir */}
                            <button type="button" disabled={ocupado !== null} onClick={() => elegirFichero(g.id)} className="inline-flex items-center gap-1 text-[12px] font-medium sm:hidden" style={{ color: COLOR_ESTADO.ambar }}>
                              {ocupado === g.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                              Subir
                            </button>
                          </>
                        )}
                      </td>
                      <td className={`${TABLA.celda} ${TABLA.derecha} max-sm:hidden`}>
                        {!g.tieneFactura && (
                          <button type="button" disabled={ocupado !== null} onClick={() => elegirFichero(g.id)} className={`${BOTON.base} ${BOTON.secundario}`}>
                            {ocupado === g.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                            Subir factura
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {datos.pendientes.length > 0 && (
            <div className="border-t border-[var(--ls-linea)]">
              <p className={`px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide ${TEXTO.t3}`}>Facturas de Gmail que no han casado solas · {datos.pendientes.length}</p>
              <ul>
                {datos.pendientes.map((p) => (
                  <FilaPendiente key={p.gmail_id} p={p} gastos={faltan} ocupado={ocupado} onAccion={(c) => void accion(c)} />
                ))}
              </ul>
            </div>
          )}

          <div className={`flex flex-wrap items-center gap-2 border-t border-[var(--ls-linea)] px-2.5 py-1.5 text-[11px] ${TEXTO.t4}`}>
            <span>Cada mañana el ERP busca las facturas en el Gmail de business@ y las adjunta solo. No se piden de sueldos ni de comisiones del banco.</span>
            {datos.gastos.length > visibles.length || verTodos ? (
              <button type="button" onClick={() => setVerTodos((v) => !v)} className={`ml-auto font-medium hover:underline ${TEXTO.t2}`}>
                {verTodos ? 'Ver solo los que faltan' : `Ver los ${datos.gastos.length} gastos`}
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  )
}

function FilaPendiente({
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
  const [gasto, setGasto] = useState('')
  // Primero los gastos de fecha más cercana a la factura
  const opciones = useMemo(() => (p.fecha ? [...gastos].sort((a, b) => diasEntre(a.fecha, p.fecha!) - diasEntre(b.fecha, p.fecha!)) : gastos).slice(0, 30), [gastos, p.fecha])
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-[var(--ls-linea)] px-2.5 py-1.5 last:border-b-0">
      <Mail className={`h-3.5 w-3.5 shrink-0 ${TEXTO.t4}`} />
      <span className="flex min-w-[200px] flex-1 flex-col">
        <span className={`truncate ${TIPO.s} ${TEXTO.t1}`} title={p.asunto ?? ''}>
          {p.proveedor ?? 'Proveedor'} · {fechaCorta(p.fecha)}
          {p.importe ? ` · ${dinero(p.importe, p.moneda ?? 'USD')}` : ''}
        </span>
        <span className={`truncate text-[11px] ${TEXTO.t4}`} title={p.motivo ?? ''}>
          {p.motivo}
        </span>
      </span>
      {p.adjunto_parte && (
        <a href={`/api/facturacion/gastos?correo=${encodeURIComponent(p.gmail_id)}&parte=${encodeURIComponent(p.adjunto_parte)}`} target="_blank" rel="noreferrer" className={`${BOTON.base} ${BOTON.secundario}`} title={p.adjunto_nombre}>
          <ExternalLink className="h-3 w-3" /> PDF
        </a>
      )}
      <select value={gasto} onChange={(e) => setGasto(e.target.value)} className={`${CAMPO.input} !h-7 max-w-[220px] text-[12px] max-sm:max-w-none max-sm:basis-full`} aria-label="Gasto al que adjuntarla">
        <option value="">Adjuntar a…</option>
        {opciones.map((g) => (
          <option key={g.id} value={g.id}>
            {fechaCorta(g.fecha)} · {g.concepto.slice(0, 28)} · {dinero(g.total, g.moneda)}
          </option>
        ))}
      </select>
      <button type="button" disabled={!gasto || ocupado !== null} onClick={() => onAccion({ accion: 'asignar', correo: p.gmail_id, gasto })} className={`${BOTON.base} ${BOTON.secundario}`}>
        {ocupado === p.gmail_id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Paperclip className="h-3 w-3" />}
        Adjuntar
      </button>
      <button type="button" disabled={ocupado !== null} onClick={() => onAccion({ accion: 'descartar', correo: p.gmail_id })} className={`${BOTON.base} ${BOTON.secundario}`} title="No es la factura de ningún gasto nuestro (p. ej. se pagó con otra tarjeta)">
        <X className="h-3 w-3" /> Descartar
      </button>
    </li>
  )
}

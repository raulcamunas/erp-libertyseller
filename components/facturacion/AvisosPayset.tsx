'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Banknote, RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { CAMPO, COLOR_ESTADO, TABLA, TEXTO, TIPO, type TonoEstado } from '@/lib/estilo/denso'
import type { FilaDeMovimiento } from '@/lib/payset/servidor'
import { Aviso, dinero, fechaCorta } from './comun'
import { CabeceraTarjeta, Pastilla, Tarjeta } from '@/components/contabilidad/ui'

/**
 * LOS AVISOS DE PAYSET: lo que ha entrado y salido, al momento, por los correos que llegan a pagos@ (lib/payset/servidor.ts).
 *
 * Solo lo ven los administradores (si la ruta dice 403, no se pinta nada). SOLO EN EL ERP: un cobro de aquí marca la factura como cobrada en
 * Tesorería y en el portal del cliente, pero a Zoho no llega hasta que se sube el extracto del mes (arriba). Lo que no se ha sabido casar
 * queda en «Por revisar» con el porqué, y aquí se le dice de qué factura es o se ignora.
 */

interface FacturaParaCasar {
  id: string
  numero: string
  cliente: string
  moneda: string
  saldo: number
  fecha: string
}

interface Respuesta {
  buzon: string
  movimientos: FilaDeMovimiento[]
  facturas: FacturaParaCasar[]
  aviso?: string
}

const QUE_ES: Record<FilaDeMovimiento['tipo'], string> = {
  cobro: 'Cobro',
  sueldo: 'Sueldo',
  envio_propio: 'A Wio / cuenta propia',
  comision: 'Comisión',
  pago: 'Pago',
  desconocido: 'Sin entender',
}

function estadoDe(m: FilaDeMovimiento): { texto: string; tono: TonoEstado } {
  if (m.estado === 'ignorado') return { texto: 'Ignorado', tono: 'gris' }
  if (m.estado === 'revisar') return { texto: 'Por revisar', tono: 'ambar' }
  if (m.tipo === 'cobro') return { texto: 'Cobrada', tono: 'verde' }
  return { texto: 'Apuntado', tono: 'azul' }
}

export function AvisosPayset() {
  const [datos, setDatos] = useState<Respuesta | null>(null)
  const [oculto, setOculto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [eleccion, setEleccion] = useState<Record<string, string>>({})
  const [guardando, setGuardando] = useState<string | null>(null)
  const [verTodo, setVerTodo] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const res = await fetch('/api/facturacion/payset', { cache: 'no-store' })
      if (res.status === 401 || res.status === 403) {
        setOculto(true)
        return
      }
      const j = (await res.json().catch(() => null)) as (Respuesta & { error?: string }) | null
      if (!res.ok || !j) throw new Error(j?.error ?? `Error ${res.status}`)
      setDatos(j)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se han podido leer los avisos de Payset')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  // Lo que llega mientras se mira, sin recargar (la tabla va por tiempo real y la RLS solo deja a los administradores)
  useEffect(() => {
    if (oculto) return
    const supabase = createClient()
    const canal = supabase
      .channel('payset_movimientos_panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payset_movimientos' }, () => void cargar())
      .subscribe()
    return () => {
      void supabase.removeChannel(canal)
    }
  }, [oculto, cargar])

  async function resolver(id: string, cuerpo: Record<string, unknown>) {
    setGuardando(id)
    setError(null)
    try {
      const res = await fetch('/api/facturacion/payset', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...cuerpo }) })
      const j = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) throw new Error(j?.error ?? `Error ${res.status}`)
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido guardar')
    } finally {
      setGuardando(null)
    }
  }

  const movimientos = useMemo(() => datos?.movimientos ?? [], [datos])
  const revisar = movimientos.filter((m) => m.estado === 'revisar')
  const visibles = verTodo ? movimientos : movimientos.slice(0, 15)

  if (oculto) return null

  return (
    <Tarjeta>
      <CabeceraTarjeta
        icono={Banknote}
        titulo="Avisos de Payset"
        tonoIcono="verde"
        sub={
          <>
            Lo que llega a {datos?.buzon ?? 'pagos@'} al momento. Solo en el ERP: a Zoho llega con el extracto del mes.
            {revisar.length > 0 && <span style={{ color: COLOR_ESTADO.ambar }}> · {revisar.length} por revisar</span>}
          </>
        }
        accion={
          <button type="button" disabled={cargando} onClick={() => void cargar()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ls-linea)] px-3 text-[12px] font-medium text-[var(--ls-t2)] hover:border-[var(--ls-linea2)] disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        }
      />
      <div className="flex flex-col gap-2 px-4 pb-4">
        {error && (
          <Aviso tono="rojo" icono={AlertTriangle}>
            {error}
          </Aviso>
        )}
        {datos?.aviso && (
          <Aviso tono="ambar" icono={AlertTriangle}>
            {datos.aviso}
          </Aviso>
        )}
        {!datos && !error && <div className="h-[60px] animate-pulse rounded-xl bg-[var(--ls-sup2)]" />}
        {datos && !datos.aviso && movimientos.length === 0 && (
          <p className={`${TIPO.s} ${TEXTO.t3}`}>
            Aún no ha llegado ningún aviso. En Gmail, un filtro con «De: payset.io» y «Asunto: New transaction» que los reenvíe a {datos.buzon}: desde ese momento, cada cobro sale aquí y como aviso.
          </p>
        )}
        {movimientos.length > 0 && (
          <div className="overflow-x-auto">
            <table className={TABLA.tabla}>
              <thead>
                <tr>
                  <th className={TABLA.cabecera}>Fecha</th>
                  <th className={TABLA.cabecera}>Cuenta</th>
                  <th className={`${TABLA.cabecera} ${TABLA.derecha}`}>Importe</th>
                  <th className={TABLA.cabecera}>Quién</th>
                  <th className={TABLA.cabecera}>Qué es</th>
                  <th className={TABLA.cabecera}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((m) => {
                  const e = estadoDe(m)
                  const entra = m.sentido === 'entra'
                  const opciones = datos?.facturas.filter((f) => f.moneda === m.moneda) ?? []
                  return (
                    <tr key={m.id} className={TABLA.fila}>
                      <td className={TABLA.celda}>{fechaCorta(m.fecha)}</td>
                      <td className={TABLA.celda}>
                        {m.moneda}
                        {m.cuenta ? ` ${m.cuenta}` : ''}
                      </td>
                      <td className={`${TABLA.celda} ${TABLA.numero}`} style={{ color: entra ? COLOR_ESTADO.verde : undefined }}>
                        {m.importe > 0 ? `${entra ? '+' : '−'}${dinero(Number(m.importe), m.moneda)}` : '—'}
                      </td>
                      <td className={`${TABLA.celda} max-w-[220px]`}>
                        <span className={TABLA.corta} title={[m.contraparte, m.concepto].filter(Boolean).join(' · ')}>
                          {m.contraparte || '—'}
                          {m.concepto && <span className={TEXTO.t3}> · {m.concepto}</span>}
                        </span>
                      </td>
                      <td className={`${TABLA.celda} whitespace-normal`}>
                        <strong>{QUE_ES[m.tipo]}</strong>
                        {m.factura_numero ? ` · ${m.factura_numero}` : ''}
                        <div className={`${TIPO.s} ${TEXTO.t3}`}>{m.porque}</div>
                        {m.estado === 'revisar' && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {entra && m.tx && (
                              <>
                                <select value={eleccion[m.id] ?? ''} onChange={(ev) => setEleccion((x) => ({ ...x, [m.id]: ev.target.value }))} className={`${CAMPO.input} max-w-[260px]`}>
                                  <option value="">¿De qué factura es?</option>
                                  {opciones.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.cliente} · {f.numero} · {dinero(f.saldo, f.moneda)}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={!eleccion[m.id] || guardando === m.id}
                                  onClick={() => void resolver(m.id, { accion: 'casar', factura: eleccion[m.id] })}
                                  className="inline-flex h-7 items-center rounded-lg px-2.5 text-[11.5px] font-semibold disabled:opacity-50"
                                  style={{ background: COLOR_ESTADO.verde, color: 'white' }}
                                >
                                  Marcar cobrada
                                </button>
                              </>
                            )}
                            <button type="button" disabled={guardando === m.id} onClick={() => void resolver(m.id, { accion: 'ignorar' })} className="inline-flex h-7 items-center rounded-lg border border-[var(--ls-linea)] px-2.5 text-[11.5px] font-medium text-[var(--ls-t2)] hover:border-[var(--ls-linea2)] disabled:opacity-50">
                              Ignorar
                            </button>
                          </div>
                        )}
                      </td>
                      <td className={TABLA.celda}>
                        <div className="flex flex-col items-start gap-1">
                          <Pastilla tono={e.tono}>{e.texto}</Pastilla>
                          {m.firma !== 'valida' && (
                            <Pastilla tono="rojo" title="El correo no lleva la firma de payset.io: no se ha casado nada solo">
                              Sin firma
                            </Pastilla>
                          )}
                          {m.en_extracto_at && (
                            <Pastilla tono="violeta" title="Ya está en el extracto subido a Zoho">
                              En Zoho
                            </Pastilla>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {movimientos.length > 15 && (
          <div>
            <button type="button" onClick={() => setVerTodo((v) => !v)} className={`${TIPO.s} font-medium text-[var(--ls-t2)] underline-offset-2 hover:underline`}>
              {verTodo ? 'Ver menos' : `Ver los ${movimientos.length}`}
            </button>
          </div>
        )}
      </div>
    </Tarjeta>
  )
}

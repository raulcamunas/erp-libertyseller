'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Send, X, XCircle } from 'lucide-react'
import { BOTON, CAMPO, COLOR_ESTADO, TABLA, TEXTO, TIPO } from '@/lib/estilo/denso'
import { COMISION_POR_DEFECTO, MAX_CONCEPTO, PROPOSITO_POR_DEFECTO, PROPOSITOS, comisionValida, conceptoPorDefecto } from '@/lib/empleados/payset'
import { monthLongLabel } from '@/lib/types/employees'

export interface PersonaAPagar {
  employeeId: string
  nombre: string
  /** «A pagar» del mes, en dólares */
  importe: number
}

interface FilaVista {
  employeeId: string
  nombre: string
  importe: number
  payset: { nombre: string; cuenta: string; swift: string; banco: string; paisBanco: string; ciudad: string; pais: string } | null
  avisos: string[]
  problemas: string[]
}

const CLAVE_PROPOSITO = 'empleados:payset-proposito'
const CLAVE_COMISION = 'empleados:payset-comision'
const usd = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} US$`

/**
 * PAGO MASIVO EN PAYSET (solo administradores). Con lo que toca pagar este mes a cada persona y sus datos de pago, el fichero de «Bulk payment» de Payset
 * listo para subir: se ve antes quién entra, cómo sale su nombre en Payset, lo que se ha deducido (el SWIFT de Bancolombia, el país del banco por su
 * SWIFT…) y lo que deja a alguien fuera (sin datos, sin SWIFT…). El ERP no paga nada: solo prepara el fichero.
 */
export function PagoPayset({ period, personas }: { period: string; personas: PersonaAPagar[] }) {
  const [abierto, setAbierto] = useState(false)
  const [filas, setFilas] = useState<FilaVista[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [concepto, setConcepto] = useState(() => conceptoPorDefecto(period))
  const [proposito, setProposito] = useState(PROPOSITO_POR_DEFECTO)
  /** Lo que se suma a cada uno por la comisión de su banco al recibir (texto: se escribe con coma o punto) */
  const [comisionTexto, setComisionTexto] = useState(String(COMISION_POR_DEFECTO).replace('.', ','))
  const [fuera, setFuera] = useState<Set<string>>(new Set())
  const [bajando, setBajando] = useState<'xlsx' | 'csv' | null>(null)

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(CLAVE_PROPOSITO)
      if (guardado && PROPOSITOS.includes(guardado)) setProposito(guardado)
      const comisionGuardada = window.localStorage.getItem(CLAVE_COMISION)
      if (comisionGuardada !== null) setComisionTexto(comisionGuardada)
    } catch {
      /* sin localStorage: el de siempre */
    }
  }, [])

  useEffect(() => setConcepto(conceptoPorDefecto(period)), [period])

  const comision = comisionValida(comisionTexto.replace(',', '.'))

  const cuerpo = useCallback(
    (formato: 'vista' | 'xlsx' | 'csv', lista: PersonaAPagar[]) =>
      JSON.stringify({ periodo: period, concepto, proposito, comision, formato, personas: lista.map((p) => ({ employeeId: p.employeeId, importe: Math.round(p.importe * 100) / 100 })) }),
    [period, concepto, proposito, comision]
  )

  const cargar = useCallback(async () => {
    setFilas(null)
    setError(null)
    if (personas.length === 0) return setFilas([])
    try {
      const res = await fetch('/api/employees/pago-payset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo('vista', personas) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'No se ha podido preparar')
      setFilas(j.filas)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    // El concepto, el propósito y la comisión no cambian quién entra: no hace falta volver a pedirlo al escribir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personas, period])

  useEffect(() => {
    if (abierto) {
      setFuera(new Set())
      void cargar()
    }
  }, [abierto, cargar])

  const listas = useMemo(() => (filas ?? []).filter((f) => f.problemas.length === 0), [filas])
  const elegidas = listas.filter((f) => !fuera.has(f.employeeId))
  const total = elegidas.reduce((s, f) => s + f.importe + comision, 0)
  const conceptoLimpio = concepto.trim()

  function cambiarProposito(p: string) {
    setProposito(p)
    try {
      window.localStorage.setItem(CLAVE_PROPOSITO, p)
    } catch {
      /* da igual */
    }
  }

  function cambiarComision(t: string) {
    setComisionTexto(t)
    try {
      window.localStorage.setItem(CLAVE_COMISION, t)
    } catch {
      /* da igual */
    }
  }

  function alternar(id: string) {
    setFuera((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function bajar(formato: 'xlsx' | 'csv') {
    setBajando(formato)
    setError(null)
    try {
      const lista = personas.filter((p) => elegidas.some((f) => f.employeeId === p.employeeId))
      const res = await fetch('/api/employees/pago-payset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo(formato, lista) })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? 'No se ha podido generar el fichero')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `payset-pagos-${period.slice(0, 7)}.${formato}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBajando(null)
    }
  }

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={`${BOTON.base} ${BOTON.alto} ${BOTON.secundario}`} title="El fichero de pago masivo para subir en Payset">
        <Send className="h-[14px] w-[14px]" />
        Pago en Payset
      </button>
      {abierto && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={() => setAbierto(false)}>
          <div
            role="dialog"
            aria-label="Pago masivo en Payset"
            className="flex max-h-[88vh] w-full max-w-[940px] flex-col overflow-hidden rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-shrink-0 border-b border-[var(--ls-linea)] p-4 pb-3">
              <div className="mb-1 flex items-center gap-2">
                <Send className="h-4 w-4" style={{ color: COLOR_ESTADO.naranja }} />
                <h2 className={`${TIPO.l} ${TEXTO.t1}`}>Pago masivo en Payset · {monthLongLabel(period)}</h2>
                <button type="button" onClick={() => setAbierto(false)} className={`ml-auto ${BOTON.icono}`} aria-label="Cerrar">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className={`${TIPO.s} ${TEXTO.t3}`}>
                El fichero de «Bulk payment» de Payset con lo que toca pagar a cada uno este mes y sus datos de pago. Lo descargas, lo subes en Payset desde la cartera en dólares y revisas allí el lote antes de confirmar. El ERP no paga nada.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[200px_1fr_200px]">
                <label className={CAMPO.contenedor}>
                  <span className={CAMPO.etiqueta}>Concepto (sale en el extracto)</span>
                  <input value={concepto} maxLength={MAX_CONCEPTO} onChange={(e) => setConcepto(e.target.value)} className={CAMPO.input} />
                  <span className={CAMPO.nota}>
                    {concepto.length}/{MAX_CONCEPTO} · sin acentos ni «#»
                  </span>
                </label>
                <label className={CAMPO.contenedor}>
                  <span className={CAMPO.etiqueta}>Propósito del pago (lista de Payset)</span>
                  <select value={proposito} onChange={(e) => cambiarProposito(e.target.value)} className={CAMPO.input}>
                    {PROPOSITOS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={CAMPO.contenedor}>
                  <span className={CAMPO.etiqueta}>Más por la comisión del banco</span>
                  <span className="relative block">
                    <input
                      value={comisionTexto}
                      inputMode="decimal"
                      onChange={(e) => cambiarComision(e.target.value.replace(/[^0-9.,]/g, ''))}
                      className={`${CAMPO.input} w-full pr-12 tabular-nums`}
                      aria-label="Dólares de más a cada persona por la comisión de su banco"
                    />
                    <span className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 ${TIPO.s} ${TEXTO.t3}`}>US$</span>
                  </span>
                  <span className={CAMPO.nota}>A cada uno · Wise les quita 6,11</span>
                </label>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              {error && (
                <p className={`${TIPO.s} mb-2`} style={{ color: COLOR_ESTADO.rojo }}>
                  {error}
                </p>
              )}
              {!filas ? (
                !error && <p className={`${TIPO.s} ${TEXTO.t3}`}>Preparando…</p>
              ) : filas.length === 0 ? (
                <p className={`${TIPO.s} ${TEXTO.t3}`}>Nadie tiene nada que cobrar en {monthLongLabel(period)}.</p>
              ) : (
                <table className={`${TABLA.tabla} !min-w-0`}>
                  <thead>
                    <tr>
                      <th className={`${TABLA.cabecera} w-8`} />
                      <th className={TABLA.cabecera}>Persona</th>
                      <th className={`${TABLA.cabecera} text-right`}>A pagar</th>
                      <th className={TABLA.cabecera}>Cuenta</th>
                      <th className={TABLA.cabecera}>Revisión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => {
                      const lista = f.problemas.length === 0
                      const dentro = lista && !fuera.has(f.employeeId)
                      return (
                        <tr key={f.employeeId} className={`${TABLA.fila} ${lista ? '' : 'opacity-80'}`}>
                          <td className={`${TABLA.celda} align-top`}>
                            <input
                              type="checkbox"
                              checked={dentro}
                              disabled={!lista}
                              onChange={() => alternar(f.employeeId)}
                              aria-label={`Incluir a ${f.nombre}`}
                              className="mt-0.5 h-3.5 w-3.5 accent-[var(--ls-acc)]"
                            />
                          </td>
                          <td className={`${TABLA.celda} align-top !whitespace-normal`}>
                            <span className={`block ${TEXTO.t1} font-medium`}>{f.nombre}</span>
                            {f.payset && <span className={`block ${TIPO.s} ${TEXTO.t3}`}>En Payset: {f.payset.nombre}</span>}
                          </td>
                          <td className={`${TABLA.celda} align-top text-right tabular-nums ${dentro ? TEXTO.t1 : TEXTO.t4}`}>
                            {usd(f.importe + comision)}
                            {comision > 0 && (
                              <span className={`block ${TIPO.s} ${TEXTO.t3}`}>
                                {usd(f.importe)} + {usd(comision)} banco
                              </span>
                            )}
                          </td>
                          <td className={`${TABLA.celda} align-top !whitespace-normal`}>
                            {f.payset ? (
                              <>
                                <span className={`block ${TEXTO.t2}`}>
                                  {f.payset.banco} {f.payset.cuenta}
                                </span>
                                <span className={`block ${TIPO.s} ${TEXTO.t3}`}>
                                  {f.payset.swift} · {f.payset.paisBanco}
                                </span>
                              </>
                            ) : (
                              <span className={TEXTO.t4}>—</span>
                            )}
                          </td>
                          <td className={`${TABLA.celda} align-top !whitespace-normal`}>
                            {f.problemas.map((p) => (
                              <span key={p} className={`flex items-start gap-1 ${TIPO.s}`} style={{ color: COLOR_ESTADO.rojo }}>
                                <XCircle className="mt-[2px] h-3 w-3 shrink-0" />
                                {p}
                              </span>
                            ))}
                            {f.avisos.map((a) => (
                              <span key={a} className={`flex items-start gap-1 ${TIPO.s}`} style={{ color: COLOR_ESTADO.ambar }}>
                                <AlertTriangle className="mt-[2px] h-3 w-3 shrink-0" />
                                {a}
                              </span>
                            ))}
                            {lista && f.avisos.length === 0 && (
                              <span className={`flex items-center gap-1 ${TIPO.s}`} style={{ color: COLOR_ESTADO.verde }}>
                                <CheckCircle2 className="h-3 w-3" />
                                Lista
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="flex flex-shrink-0 flex-wrap items-center gap-2 border-t border-[var(--ls-linea)] p-4 pt-3">
              <div className="min-w-0">
                <p className={`${TIPO.l} ${TEXTO.t1} tabular-nums`}>
                  {elegidas.length} {elegidas.length === 1 ? 'persona' : 'personas'} · {usd(total)}
                </p>
                <p className={`${TIPO.s} ${TEXTO.t3}`}>La cartera en dólares de Payset tiene que tener al menos esto (más sus comisiones).</p>
              </div>
              <span className="ml-auto inline-flex gap-1.5">
                <button type="button" disabled={!elegidas.length || !conceptoLimpio || bajando !== null} onClick={() => void bajar('csv')} className={`${BOTON.base} ${BOTON.alto} ${BOTON.secundario}`}>
                  <Download className="h-[14px] w-[14px]" />
                  {bajando === 'csv' ? 'Generando…' : 'CSV'}
                </button>
                <button type="button" disabled={!elegidas.length || !conceptoLimpio || bajando !== null} onClick={() => void bajar('xlsx')} className={`${BOTON.base} ${BOTON.alto} ${BOTON.primario}`}>
                  <Download className="h-[14px] w-[14px]" />
                  {bajando === 'xlsx' ? 'Generando…' : 'Descargar Excel'}
                </button>
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

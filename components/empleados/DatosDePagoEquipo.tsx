'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, Copy, Eye, EyeOff, Landmark, Link2, MessageCircle, X } from 'lucide-react'
import { BOTON, COLOR_ESTADO, TABLA, TEXTO, TIPO } from '@/lib/estilo/denso'
import { NOMBRE_DEL_TIPO, motivoParaPedirDeNuevo, type DatosDePago, type TipoDeCuenta } from '@/lib/empleados/datos-de-pago'

interface Fila {
  employeeId: string
  nombre: string
  activo: boolean
  datos: { tipo: TipoDeCuenta; titular: string; banco: string; paisBanco: string; moneda: string; cuenta: string; enviado: string } | null
  enlace: { ruta: string; caduca: string; aperturas: number } | null
}

interface Completo {
  employeeId: string
  datos: DatosDePago
  enviado: string
}

/** Lo que se enseña de cada cuenta al verla entera, en este orden; lo vacío no sale */
const CAMPOS: { etiqueta: string; valor: (d: DatosDePago) => string | null | undefined; numero?: boolean }[] = [
  { etiqueta: 'Titular', valor: (d) => d.titular },
  { etiqueta: 'Tipo de cuenta', valor: (d) => NOMBRE_DEL_TIPO[d.tipo] ?? d.tipo },
  { etiqueta: 'Banco', valor: (d) => d.banco },
  { etiqueta: 'País del banco', valor: (d) => d.paisBanco },
  { etiqueta: 'Moneda', valor: (d) => d.moneda },
  { etiqueta: 'Número de cuenta', valor: (d) => d.numeroCuenta, numero: true },
  { etiqueta: 'Routing number', valor: (d) => d.numeroRuta, numero: true },
  { etiqueta: 'IBAN', valor: (d) => d.iban, numero: true },
  { etiqueta: 'CLABE', valor: (d) => d.clabe, numero: true },
  { etiqueta: 'SWIFT / BIC', valor: (d) => d.swift, numero: true },
  { etiqueta: 'Corriente o ahorros', valor: (d) => (d.tipoCuentaBancaria === 'ahorros' ? 'Ahorros (savings)' : d.tipoCuentaBancaria === 'corriente' ? 'Corriente (checking)' : null) },
  { etiqueta: 'Documento', valor: (d) => d.documento, numero: true },
  { etiqueta: 'Dirección', valor: (d) => d.calle },
  { etiqueta: 'Ciudad', valor: (d) => [d.ciudad, d.estado, d.codigoPostal].filter(Boolean).join(', ') },
  { etiqueta: 'País', valor: (d) => d.pais },
  { etiqueta: 'Confirmó la moneda', valor: (d) => (d.confirmaMoneda || d.confirmaUsd ? 'Sí' : 'No') },
]

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

const mensaje = (nombre: string, url: string) =>
  `Hola ${nombre.split(' ')[0]}. Para hacerte los pagos necesito tus datos bancarios: de una cuenta de EE. UU. en dólares, con su routing number (si cobras en Wise, la tuya en USD), o de una cuenta europea en euros (IBAN). Rellénalos aquí, tal y como aparecen en tu banco (te lleva 2 minutos):\n\n${url}\n\nEl enlace es solo para ti, sirve una vez y caduca en 7 días. Nunca te pediremos contraseñas ni códigos.`

/**
 * DATOS DE PAGO DEL EQUIPO (solo administradores). De cada persona: si ya ha enviado sus datos (banco y las 4 últimas cifras, nunca la cuenta entera)
 * y su enlace para pedírselos, con el mensaje de WhatsApp ya escrito.
 */
export function DatosDePagoEquipo() {
  const [abierto, setAbierto] = useState(false)
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  // Los datos enteros: solo se piden al pulsar «Ver todos los datos» y se olvidan al ocultarlos o cerrar
  const [completos, setCompletos] = useState<Map<string, Completo> | null>(null)
  const [cargandoCompletos, setCargandoCompletos] = useState(false)

  async function verCompletos() {
    if (completos) {
      setCompletos(null)
      return
    }
    setCargandoCompletos(true)
    try {
      const res = await fetch('/api/employees/datos-de-pago?completo=1', { cache: 'no-store' })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'No se han podido leer')
      setCompletos(new Map((j.completos as Completo[]).map((c) => [c.employeeId, c])))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCargandoCompletos(false)
    }
  }

  function cerrar() {
    setAbierto(false)
    setCompletos(null)
  }

  async function copiarDato(clave: string, valor: string) {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(clave)
      setTimeout(() => setCopiado((c) => (c === clave ? null : c)), 1500)
    } catch {
      window.prompt('Cópialo:', valor)
    }
  }

  const cargar = useCallback(async () => {
    try {
      const res = await fetch('/api/employees/datos-de-pago', { cache: 'no-store' })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'No se ha podido leer')
      setFilas(j.equipo)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    if (abierto) void cargar()
  }, [abierto, cargar])

  async function copiar(f: Fila, ruta: string, conMensaje: boolean) {
    const url = `${window.location.origin}${ruta}`
    try {
      await navigator.clipboard.writeText(conMensaje ? mensaje(f.nombre, url) : url)
      setCopiado(`${f.employeeId}-${conMensaje ? 'm' : 'u'}`)
      setTimeout(() => setCopiado(null), 2000)
    } catch {
      window.prompt('Cópialo:', conMensaje ? mensaje(f.nombre, url) : url)
    }
  }

  async function generar(f: Fila) {
    if (f.datos && !window.confirm(`${f.nombre} ya envió sus datos. Si genera otro enlace y lo rellena, sustituirá a los actuales. ¿Seguimos?`)) return
    setOcupado(f.employeeId)
    try {
      const res = await fetch('/api/employees/datos-de-pago', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employeeId: f.employeeId }) })
      const j = await res.json()
      if (!res.ok) throw new Error(j.error ?? 'No se ha podido crear')
      await copiar(f, j.ruta, true)
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado(null)
    }
  }

  const visibles = (filas ?? []).filter((f) => f.activo || f.datos)
  // Solo vale una cuenta en dólares de EE. UU. (con routing) o con IBAN: las demás hay que volver a pedirlas
  const vale = (f: Fila) => !!f.datos && motivoParaPedirDeNuevo(f.datos) === null
  const conDatos = visibles.filter(vale).length

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={`${BOTON.base} ${BOTON.alto} ${BOTON.secundario}`}>
        <Landmark className="h-[14px] w-[14px]" />
        Datos de pago
      </button>
      {abierto && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={cerrar}>
          <div className={`max-h-[88vh] w-full ${completos ? 'max-w-[1180px]' : 'max-w-[860px]'} overflow-auto rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-4`} onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center gap-2">
              <h2 className={`${TIPO.l} ${TEXTO.t1}`}>Datos de pago del equipo</h2>
              {filas && <span className={`${TIPO.s} ${TEXTO.t3}`}>· {conDatos} de {visibles.length} con cuenta válida</span>}
              <button
                type="button"
                onClick={() => void verCompletos()}
                disabled={cargandoCompletos || !filas}
                className={`ml-auto ${BOTON.base} ${completos ? BOTON.primario : BOTON.secundario}`}
                title="Ver la cuenta entera, el routing, el IBAN y la dirección de cada uno para revisarlos"
              >
                {completos ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {cargandoCompletos ? 'Cargando…' : completos ? 'Ocultar los datos' : 'Ver todos los datos'}
              </button>
              <button type="button" onClick={cerrar} className={BOTON.icono} aria-label="Cerrar">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className={`${TIPO.s} ${TEXTO.t3} mb-3`}>
              «Pedir datos» crea un enlace de un solo uso (7 días) y copia el mensaje para WhatsApp. La persona lo rellena desde el móvil y te llega un aviso. {completos ? 'Estás viendo los datos enteros: se ocultan solos al cerrar.' : 'Aquí solo se ve el banco y las 4 últimas cifras; «Ver todos los datos» los enseña enteros para revisarlos.'}
            </p>
            {error && <p className={`${TIPO.s} mb-2`} style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
            {!filas ? (
              <p className={`${TIPO.s} ${TEXTO.t3}`}>Cargando…</p>
            ) : (
              <table className={TABLA.tabla}>
                <thead>
                  <tr>
                    <th className={TABLA.cabecera}>Persona</th>
                    <th className={TABLA.cabecera}>Datos</th>
                    <th className={TABLA.cabecera}>Enlace</th>
                    <th className={TABLA.cabecera} />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => (
                    <tr key={f.employeeId} className={TABLA.fila}>
                      <td className={TABLA.celda}>
                        <span className={TEXTO.t1}>{f.nombre}</span>
                      </td>
                      <td className={`${TABLA.celda} whitespace-normal`}>
                        {f.datos && !vale(f) ? (
                          <span className="inline-flex items-center gap-1" style={{ color: COLOR_ESTADO.ambar }} title="Solo vale una cuenta en dólares de EE. UU. (con routing number) o con IBAN">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {f.datos.banco} {f.datos.cuenta} · {motivoParaPedirDeNuevo(f.datos)}: pídesela de nuevo
                          </span>
                        ) : f.datos ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.verde }} />
                            {f.datos.banco} {f.datos.cuenta} · {NOMBRE_DEL_TIPO[f.datos.tipo]} · {f.datos.moneda}
                            <span className={TEXTO.t3}> · {fecha(f.datos.enviado)}</span>
                          </span>
                        ) : (
                          <span style={{ color: COLOR_ESTADO.ambar }}>Sin datos</span>
                        )}
                      </td>
                      <td className={TABLA.celda}>
                        {f.enlace ? (
                          <span className={TEXTO.t3}>
                            caduca el {fecha(f.enlace.caduca)} · {f.enlace.aperturas ? `abierto ${f.enlace.aperturas} ${f.enlace.aperturas === 1 ? 'vez' : 'veces'}` : 'sin abrir'}
                          </span>
                        ) : (
                          <span className={TEXTO.t4}>—</span>
                        )}
                      </td>
                      <td className={`${TABLA.celda} text-right`}>
                        <span className="inline-flex gap-1">
                          {f.enlace && (
                            <>
                              <button type="button" onClick={() => void copiar(f, f.enlace!.ruta, true)} className={`${BOTON.base} ${BOTON.secundario}`} title="Copiar el mensaje de WhatsApp con el enlace">
                                <MessageCircle className="h-3.5 w-3.5" />
                                {copiado === `${f.employeeId}-m` ? 'Copiado' : 'Mensaje'}
                              </button>
                              <button type="button" onClick={() => void copiar(f, f.enlace!.ruta, false)} className={`${BOTON.base} ${BOTON.secundario}`} title="Copiar solo el enlace">
                                <Copy className="h-3.5 w-3.5" />
                                {copiado === `${f.employeeId}-u` ? 'Copiado' : 'Enlace'}
                              </button>
                            </>
                          )}
                          <button type="button" disabled={ocupado !== null} onClick={() => void generar(f)} className={`${BOTON.base} ${vale(f) || f.enlace ? BOTON.secundario : BOTON.primario}`}>
                            <Link2 className="h-3.5 w-3.5" />
                            {ocupado === f.employeeId ? 'Creando…' : f.enlace ? 'Nuevo enlace' : f.datos ? 'Pedir de nuevo' : 'Pedir datos'}
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {completos && filas && (
              <div className="mt-4 grid items-start gap-3 md:grid-cols-2">
                {visibles.map((f) => {
                  const c = completos.get(f.employeeId)
                  const motivo = c ? motivoParaPedirDeNuevo(c.datos) : null
                  return (
                    <section key={f.employeeId} className="rounded-[8px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] p-3">
                      <header className="mb-2 flex items-center gap-2">
                        <h3 className={`${TIPO.m} font-semibold ${TEXTO.t1}`}>{f.nombre}</h3>
                        {c ? (
                          motivo ? (
                            <span className={`inline-flex items-center gap-1 ${TIPO.s}`} style={{ color: COLOR_ESTADO.ambar }}>
                              <AlertTriangle className="h-3.5 w-3.5" /> {motivo}
                            </span>
                          ) : (
                            <span className={`inline-flex items-center gap-1 ${TIPO.s}`} style={{ color: COLOR_ESTADO.verde }}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Cuenta válida
                            </span>
                          )
                        ) : null}
                        {c && <span className={`ml-auto ${TIPO.s} ${TEXTO.t3}`}>enviado el {fecha(c.enviado)}</span>}
                      </header>
                      {!c ? (
                        <p className={`${TIPO.s}`} style={{ color: COLOR_ESTADO.ambar }}>
                          Todavía no ha enviado sus datos.
                        </p>
                      ) : (
                        <dl className="grid grid-cols-[132px_1fr] gap-x-3 gap-y-[3px]">
                          {CAMPOS.map((campo) => {
                            const v = campo.valor(c.datos)
                            if (!v) return null
                            const clave = `${f.employeeId}-${campo.etiqueta}`
                            return (
                              <div key={campo.etiqueta} className="contents">
                                <dt className={`${TIPO.s} ${TEXTO.t3} py-[3px]`}>{campo.etiqueta}</dt>
                                <dd className="group flex min-w-0 items-center gap-1.5">
                                  <span className={`${TIPO.s} ${TEXTO.t1} min-w-0 break-all ${campo.numero ? 'font-mono tabular-nums tracking-[0.02em]' : ''}`}>{v}</span>
                                  <button
                                    type="button"
                                    onClick={() => void copiarDato(clave, v)}
                                    className={`${BOTON.icono} shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100`}
                                    title={`Copiar ${campo.etiqueta.toLowerCase()}`}
                                    aria-label={`Copiar ${campo.etiqueta.toLowerCase()} de ${f.nombre}`}
                                  >
                                    {copiado === clave ? <Check className="h-3 w-3" style={{ color: COLOR_ESTADO.verde }} /> : <Copy className="h-3 w-3" />}
                                  </button>
                                </dd>
                              </div>
                            )
                          })}
                        </dl>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}

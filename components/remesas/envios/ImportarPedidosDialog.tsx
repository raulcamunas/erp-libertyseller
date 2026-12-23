'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Download, Link2, Loader2, PackageSearch, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Dialogo } from '@/components/plataforma/comun'
import { Boton } from '@/components/ui-ls'
import { COLOR_ESTADO, TABLA } from '@/lib/estilo/denso'
import type { EnvioNuevo } from '@/lib/fba/envios-nuevos'
import { ESTADOS, type EstadoRemesa } from '@/lib/fba/flujo'
import { ESTADO_INBOUND_TEXTO } from '@/lib/fba/inbound-estados'
import { cx } from '../comun/ui'
import { fecha } from '../formato'

/**
 * IMPORTAR PEDIDOS: los envíos que Amazon tiene en la cuenta de este cliente y el ERP todavía no, para traerlos de golpe.
 *
 * Es lo contrario de «Traer envío de Amazon» (uno, tecleando su número FBA): aquí se le pregunta a Amazon qué hay, se marcan los que valen y se importan
 * todos. Los que se importan nacen ya enlazados y, a partir de ahí, se siguen solos (estado cada hora y ventas cada día).
 *
 * Se importan por TANDAS DE 4 (el servidor admite hasta 8 por llamada y cada envío son varias consultas a Amazon): se ve el avance y un fallo no tira los demás.
 *
 * EL QUE ES UNA PROPUESTA (23 dic 2026, el «+1» de ShoesF que no se iba): si el envío lleva las referencias de una propuesta abierta, no se marca
 * para importar (saldría dos veces) y lleva «Enlazar con ella»: guarda su número en la propuesta, lo comprueba contra Amazon y la marca enviada,
 * lo mismo que «Marcar como enviada» en Propuestas. Solo desde «Lista»: antes hay que terminar de encajarla.
 *
 * Quien lo monta, en `onImportados`, hace el `router.refresh()` de siempre seguido de `invalidarRemesas(clienteId)`.
 * Con el kit: botones de components/ui-ls y, en el móvil, cada envío es una tarjeta con su casilla (la tabla, desde sm).
 */

const POR_TANDA = 4

interface Respuesta {
  nuevos?: EnvioNuevo[]
  error?: string | null
  sinConexion?: boolean
  comprobadoAt?: string
}

export function ImportarPedidosDialog({
  clienteId,
  clienteNombre,
  conPropuestasListas,
  onCerrar,
  onImportados,
  onManual,
}: {
  clienteId: string
  clienteNombre: string
  /** Hay propuestas ya encajadas esperando su número de Amazon: se avisa de que lo suyo es enlazarlas, no importarlas aparte */
  conPropuestasListas: boolean
  onCerrar: () => void
  /** Los envíos importados (ids de remesa), para refrescar y abrir el primero */
  onImportados: (ids: string[]) => void
  /** Pasar a traer uno por su número */
  onManual: () => void
}) {
  const [datos, setDatos] = useState<Respuesta | null>(null)
  const [cargando, setCargando] = useState(true)
  const [falloDeRed, setFalloDeRed] = useState<string | null>(null)
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [importando, setImportando] = useState<{ hechos: number; total: number } | null>(null)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [enlazando, setEnlazando] = useState<string | null>(null)

  const cargar = useCallback(
    async (refrescar: boolean) => {
      setCargando(true)
      setFalloDeRed(null)
      try {
        const res = await fetch(`/api/fba/remesas/envios-nuevos?clienteId=${clienteId}${refrescar ? '&refrescar=1' : ''}`)
        const p = (await res.json().catch(() => null)) as (Respuesta & { error?: string }) | null
        if (!res.ok || !p) {
          setFalloDeRed(p?.error ?? 'No se ha podido consultar Amazon')
          return
        }
        setDatos(p)
        // Por defecto, todos marcados (lo normal es traerlos todos) menos los que son una propuesta: esos se enlazan
        setElegidos(new Set((p.nuevos ?? []).filter((e) => !e.propuesta).map((e) => e.shipmentId)))
      } catch {
        setFalloDeRed('No se ha podido consultar Amazon')
      } finally {
        setCargando(false)
      }
    },
    [clienteId]
  )

  useEffect(() => {
    void cargar(false)
  }, [cargar])

  const nuevos = useMemo(() => datos?.nuevos ?? [], [datos])
  const variosMercados = new Set(nuevos.map((e) => e.mercadoId)).size > 1
  const todos = nuevos.length > 0 && elegidos.size === nuevos.length

  function alternar(id: string) {
    setElegidos((a) => {
      const b = new Set(a)
      if (b.has(id)) b.delete(id)
      else b.add(id)
      return b
    })
  }

  async function importar() {
    const lista = nuevos.filter((e) => elegidos.has(e.shipmentId))
    if (lista.length === 0) return
    setErrores({})
    setImportando({ hechos: 0, total: lista.length })
    const creados: string[] = []
    let masAntiguo: { id: string; fecha: string } | null = null
    const fallos: Record<string, string> = {}
    for (let i = 0; i < lista.length; i += POR_TANDA) {
      const tanda = lista.slice(i, i + POR_TANDA)
      try {
        const res = await fetch('/api/fba/remesas/envios-nuevos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clienteId, envios: tanda.map((e) => ({ shipmentId: e.shipmentId, mercadoId: e.mercadoId })) }),
        })
        const p = (await res.json().catch(() => null)) as { error?: string; importados?: Array<{ id: string; fecha?: string }>; fallidos?: Array<{ shipmentId: string; error: string }> } | null
        if (!res.ok || !p) for (const e of tanda) fallos[e.shipmentId] = p?.error ?? 'No se ha podido importar'
        else {
          for (const m of p.importados ?? []) {
            creados.push(m.id)
            if (m.fecha && (!masAntiguo || m.fecha < masAntiguo.fecha)) masAntiguo = { id: m.id, fecha: m.fecha }
          }
          for (const f of p.fallidos ?? []) fallos[f.shipmentId] = f.error
        }
      } catch {
        for (const e of tanda) fallos[e.shipmentId] = 'Se ha cortado la conexión'
      }
      setImportando({ hechos: Math.min(lista.length, i + tanda.length), total: lista.length })
    }
    setImportando(null)
    setErrores(fallos)
    const nFallos = Object.keys(fallos).length
    if (creados.length > 0) {
      toast.success(creados.length === 1 ? 'Envío importado' : `${creados.length} envíos importados`)
      onImportados(creados)
      // Las ventas se leen solas desde el envío más antiguo que se acaba de traer: si no, el FIFO lo pinta intacto hasta la pasada de la noche. Tarda unos minutos
      // y solo la puede lanzar la agencia (si no, la pasada de la noche lo recoge igual); aquí no se espera a que acabe
      const desde = masAntiguo as { id: string; fecha: string } | null
      if (desde) {
        toast.message(`Leyendo las ventas desde el ${desde.fecha.split('-').reverse().join('/')}…`, { description: 'Tarda unos minutos. Puedes seguir trabajando: el FIFO se pone al día solo.' })
        void fetch(`/api/fba/sincronizar?remesa=${encodeURIComponent(desde.id)}`, { method: 'POST' }).catch(() => undefined)
      }
    }
    if (nFallos === 0) onCerrar()
    else {
      toast.error(`${nFallos} no se han podido importar: míralos en la lista`)
      // Se quitan de la lista los que sí han entrado y se dejan los que han fallado
      setDatos((d) => (d ? { ...d, nuevos: (d.nuevos ?? []).filter((e) => fallos[e.shipmentId] !== undefined) } : d))
      setElegidos(new Set(Object.keys(fallos)))
    }
  }

  /** El envío ES esa propuesta: su número a la propuesta, comprobado contra Amazon, y enviada (como «Marcar como enviada» en Propuestas) */
  async function enlazar(e: EnvioNuevo) {
    const p = e.propuesta
    if (!p || p.estado !== 'lista' || enlazando) return
    setEnlazando(e.shipmentId)
    setErrores((x) => ({ ...x, [e.shipmentId]: '' }))
    const fallo = (texto: string) => setErrores((x) => ({ ...x, [e.shipmentId]: texto }))
    try {
      const guardado = await fetch(`/api/fba/remesas/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referenciaEnvio: e.shipmentId }),
      })
      if (!guardado.ok) return fallo(((await guardado.json().catch(() => null)) as { error?: string } | null)?.error ?? 'No se ha podido guardar el número en la propuesta')
      const comprobado = await fetch(`/api/fba/remesas/${p.id}/seguir`, { method: 'POST' })
      if (!comprobado.ok) return fallo(((await comprobado.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Amazon no ha podido comprobar el número')
      const enviada = await fetch(`/api/fba/remesas/${p.id}/estado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hasta: 'enviada', desde: p.estado }),
      })
      const r = (await enviada.json().catch(() => null)) as { error?: string; motivos?: string[] } | null
      if (!enviada.ok) return fallo(r?.motivos?.join(' · ') ?? r?.error ?? 'No se ha podido marcar como enviada')
      toast.success(`Enlazada: «${p.nombre}» ya está en Envíos con el número ${e.shipmentId}`)
      const quedan = nuevos.filter((x) => x.shipmentId !== e.shipmentId)
      setDatos((d) => (d ? { ...d, nuevos: quedan } : d))
      setElegidos((a) => {
        const b = new Set(a)
        b.delete(e.shipmentId)
        return b
      })
      onImportados([p.id])
      if (quedan.length === 0) onCerrar()
    } catch {
      fallo('Se ha cortado la conexión con el servidor: vuelve a probar (lo que ya se hizo no se repite)')
    } finally {
      setEnlazando(null)
    }
  }
  const hayPropuestas = nuevos.some((e) => e.propuesta)

  return (
    <Dialogo
      titulo="Importar pedidos"
      entradilla={`Envíos que Amazon tiene en la cuenta de ${clienteNombre} (del último año) y que todavía no están en el ERP. Marca los que quieras traer.`}
      onCerrar={onCerrar}
      ancho="max-w-[820px]"
      pie={
        <>
          <Boton tamano="sm" variante="fantasma" icono={PackageSearch} onClick={onManual} className="mr-auto" title="Traer uno solo, escribiendo su número FBA">
            Traer uno por su número
          </Boton>
          <Boton tamano="sm" onClick={onCerrar}>
            Cerrar
          </Boton>
          <Boton tamano="sm" variante="primario" icono={Download} cargando={importando !== null} onClick={() => void importar()} disabled={elegidos.size === 0 || cargando}>
            {importando ? `Importando ${importando.hechos}/${importando.total}…` : `Importar ${elegidos.size > 0 ? `${elegidos.size} ` : ''}${elegidos.size === 1 ? 'envío' : 'envíos'}`}
          </Boton>
        </>
      }
    >
      {conPropuestasListas && !hayPropuestas && (
        <p className="rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] leading-[1.5] text-[var(--ls-t2)]" style={{ borderLeft: `3px solid ${COLOR_ESTADO.ambar}` }}>
          Este cliente tiene propuestas ya encajadas. Si un envío de la lista es de una de ellas, no lo importes aparte: ábrela en <b>Propuestas</b> y enlázala con su número, para no tenerlo duplicado.
        </p>
      )}

      {cargando && !datos && (
        <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Preguntando a Amazon…
        </div>
      )}

      {falloDeRed && (
        <div className="flex items-start gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] text-[var(--ls-t1)]" style={{ borderLeft: `3px solid ${COLOR_ESTADO.rojo}` }} role="alert">
          <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.rojo }} />
          {falloDeRed}
        </div>
      )}

      {datos?.sinConexion && <p className="py-8 text-center text-[12.5px] text-[var(--ls-t3)]">Este cliente no tiene conectada su cuenta de Amazon, así que no se pueden consultar sus envíos.</p>}

      {datos && !datos.sinConexion && datos.error && (
        <div className="flex items-start gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] text-[var(--ls-t1)]" style={{ borderLeft: `3px solid ${COLOR_ESTADO.ambar}` }}>
          <AlertTriangle className="mt-[2px] h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
          Amazon no ha contestado del todo: {datos.error}
        </div>
      )}

      {datos && !datos.sinConexion && nuevos.length === 0 && !datos.error && (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--ls-acc-suave)] text-[var(--ls-acc)]">
            <Check className="h-4 w-4" />
          </span>
          <p className="text-[13px] font-medium text-[var(--ls-t1)]">No hay envíos nuevos</p>
          <p className="max-w-[420px] text-[12px] text-[var(--ls-t3)]">Todo lo que Amazon tiene en esta cuenta, y que ya ha salido, está en el ERP.</p>
        </div>
      )}

      {nuevos.length > 0 && (
        <div className="hidden max-h-[380px] overflow-auto rounded-[10px] border border-[var(--ls-linea)] sm:block">
          <table className={TABLA.tabla}>
            <thead>
              <tr>
                <th className={cx(TABLA.cabecera, 'w-[34px]')}>
                  <input type="checkbox" checked={todos} onChange={() => setElegidos(todos ? new Set() : new Set(nuevos.map((e) => e.shipmentId)))} aria-label="Marcar todos" />
                </th>
                <th className={TABLA.cabecera}>Envío</th>
                <th className={TABLA.cabecera}>Número FBA</th>
                <th className={TABLA.cabecera}>Estado en Amazon</th>
                <th className={TABLA.cabecera}>Creado</th>
              </tr>
            </thead>
            <tbody>
              {nuevos.map((e) => (
                <tr key={e.shipmentId} className={cx(TABLA.fila, 'cursor-pointer')} onClick={() => alternar(e.shipmentId)}>
                  <td className={TABLA.celda}>
                    <input type="checkbox" checked={elegidos.has(e.shipmentId)} onChange={() => alternar(e.shipmentId)} onClick={(ev) => ev.stopPropagation()} aria-label={`Importar ${e.shipmentId}`} />
                  </td>
                  <td className={cx(TABLA.celda, 'max-w-[320px] text-[var(--ls-t1)]', !e.propuesta && 'truncate')}>
                    {e.nombre ?? '—'}
                    {variosMercados && <span className="ml-2 text-[11px] text-[var(--ls-t4)]">{e.mercadoNombre}</span>}
                    <DestinoDeEnvioTexto destino={e.destino} />
                    <EsUnaPropuesta envio={e} enlazando={enlazando} onEnlazar={() => void enlazar(e)} />
                    {errores[e.shipmentId] && (
                      <span className="mt-[2px] flex items-center gap-1 text-[11px]" style={{ color: COLOR_ESTADO.rojo }}>
                        <AlertTriangle className="h-3 w-3" /> {errores[e.shipmentId]}
                      </span>
                    )}
                  </td>
                  <td className={cx(TABLA.celda, 'font-mono text-[11.5px] text-[var(--ls-t3)]')}>{e.shipmentId}</td>
                  <td className={cx(TABLA.celda, 'text-[var(--ls-t2)]')}>{ESTADO_INBOUND_TEXTO[e.estado]?.texto ?? e.estado}</td>
                  <td className={cx(TABLA.celda, 'tabular-nums text-[var(--ls-t3)]')}>{e.diaCreacion ? fecha(e.diaCreacion) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {nuevos.length > 0 && (
        <ul className="flex flex-col gap-2 sm:hidden" aria-label="Envíos nuevos en Amazon">
          <li>
            <label className="flex min-h-[44px] items-center gap-3 px-1 text-[13px] text-[var(--ls-t2)]">
              <input type="checkbox" className="h-5 w-5" checked={todos} onChange={() => setElegidos(todos ? new Set() : new Set(nuevos.map((e) => e.shipmentId)))} />
              Marcar todos
            </label>
          </li>
          {nuevos.map((e) => (
            <li key={e.shipmentId}>
              <label
                className={cx(
                  'flex items-start gap-3 rounded-[14px] border bg-[var(--ls-sup)] p-3',
                  elegidos.has(e.shipmentId) ? 'border-[color-mix(in_srgb,var(--ls-acc-graf)_45%,var(--ls-linea))]' : 'border-[var(--ls-linea)]'
                )}
              >
                <input type="checkbox" className="mt-[2px] h-5 w-5 shrink-0" checked={elegidos.has(e.shipmentId)} onChange={() => alternar(e.shipmentId)} aria-label={`Importar ${e.shipmentId}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{e.nombre ?? e.shipmentId}</span>
                  <span className="mt-[2px] block truncate text-[12px] text-[var(--ls-t3)]">
                    <span className="font-mono">{e.shipmentId}</span> · {ESTADO_INBOUND_TEXTO[e.estado]?.texto ?? e.estado}
                    {e.diaCreacion ? ` · ${fecha(e.diaCreacion)}` : ''}
                    {variosMercados ? ` · ${e.mercadoNombre}` : ''}
                  </span>
                  <DestinoDeEnvioTexto destino={e.destino} />
                  <EsUnaPropuesta envio={e} enlazando={enlazando} onEnlazar={() => void enlazar(e)} />
                  {errores[e.shipmentId] && (
                    <span className="mt-1 flex items-center gap-1 text-[12px]" style={{ color: COLOR_ESTADO.rojo }}>
                      <AlertTriangle className="h-3 w-3" aria-hidden /> {errores[e.shipmentId]}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {datos && !datos.sinConexion && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ls-t4)]">
          <span>{datos.comprobadoAt ? `Mirado en Amazon a las ${new Date(datos.comprobadoAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
          <Boton tamano="sm" variante="fantasma" icono={RefreshCw} cargando={cargando} disabled={importando !== null} onClick={() => void cargar(true)}>
            Volver a mirar en Amazon
          </Boton>
        </div>
      )}
    </Dialogo>
  )
}

/**
 * Por qué este envío no ha entrado solo (lib/fba/envios-nuevos.ts): el historial, de antes de que el ERP siguiera al cliente, y los que no llevan
 * fecha en el nombre. Los 'solo' entran en la próxima pasada (cada media hora), así que no dicen nada.
 */
function DestinoDeEnvioTexto({ destino }: { destino?: EnvioNuevo['destino'] }) {
  if (destino !== 'historial' && destino !== 'a_mano') return null
  return (
    <span className="mt-[2px] block text-[11px] text-[var(--ls-t4)]">
      {destino === 'historial' ? 'Antiguo: de antes de que el ERP siguiera a este cliente' : 'Sin fecha en el nombre: no entra solo para no ponerle la de hoy'}
    </span>
  )
}

/** El envío es una propuesta abierta del ERP: se dice cuál y, si ya está «Lista», se enlaza con un botón (el clic no marca la fila) */
function EsUnaPropuesta({ envio, enlazando, onEnlazar }: { envio: EnvioNuevo; enlazando: string | null; onEnlazar: () => void }) {
  const p = envio.propuesta
  if (!p) return null
  const fase = ESTADOS[p.estado as EstadoRemesa]?.texto ?? p.estado
  const iguales = p.coinciden === p.total ? `sus ${p.total} referencias` : `${p.coinciden} de sus ${p.total} referencias`
  return (
    <span className="mt-1.5 block whitespace-normal rounded-[8px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-2 text-[11.5px] leading-[1.45] text-[var(--ls-t2)]" style={{ borderLeft: `3px solid ${COLOR_ESTADO.ambar}` }}>
      Es la propuesta <b className="text-[var(--ls-t1)]">«{p.nombre}»</b>: lleva {iguales}.{' '}
      {p.estado === 'lista' ? (
        <>
          No la importes aparte (saldría dos veces): enlázala y pasa a Envíos con este número.
          <span className="mt-1.5 block" onClick={(ev) => ev.stopPropagation()}>
            <Boton tamano="sm" variante="secundario" icono={Link2} cargando={enlazando === envio.shipmentId} disabled={enlazando !== null && enlazando !== envio.shipmentId} onClick={onEnlazar}>
              {enlazando === envio.shipmentId ? 'Enlazando…' : 'Enlazar con ella'}
            </Boton>
          </span>
        </>
      ) : (
        <>Está en «{fase}»: termina de encajarla en Propuestas y enlázala ahí con este número.</>
      )}
    </span>
  )
}

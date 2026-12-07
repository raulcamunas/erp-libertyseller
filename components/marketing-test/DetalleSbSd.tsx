'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, RefreshCw } from 'lucide-react'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { COINCIDENCIA_ES } from '@/lib/ads/segmentaciones-calculo'
import type { TipoDeSegmentacionSbSd } from '@/lib/ads/sbsd-calculo'
import type { DetalleSbSd as Detalle, ObjetivoDeCampanaSbSd, TerminoDeCampanaSb } from '@/lib/ads/sbsd-sincronizar'
import { llamar } from './llamar'
import { consultaDePeriodo, PuntoDeEstado, textoDeEstado, type Periodo } from './piezas'
import { dinero, entero, porcentaje } from './formato'

type Metrica = 'impresiones' | 'clics' | 'ctr' | 'cpc' | 'gasto' | 'pedidos' | 'ventas' | 'acos'
type Orden = 'texto' | 'puja' | Metrica

const TIPO_ES: Record<TipoDeSegmentacionSbSd, string> = { keyword: 'Palabra clave', producto: 'Producto', categoria: 'Categoría', audiencia: 'Audiencia', otra: 'Segmentación' }

const COLUMNAS: Array<{ id: Metrica; nombre: string; titulo: string }> = [
  { id: 'impresiones', nombre: 'Impr.', titulo: 'Impresiones' },
  { id: 'clics', nombre: 'Clics', titulo: 'Clics' },
  { id: 'ctr', nombre: 'CTR', titulo: 'Clics ÷ impresiones' },
  { id: 'cpc', nombre: 'CPC', titulo: 'Coste por clic' },
  { id: 'gasto', nombre: 'Gasto', titulo: 'Gasto' },
  { id: 'pedidos', nombre: 'Pedidos', titulo: 'Pedidos atribuidos a 14 días' },
  { id: 'ventas', nombre: 'Ventas', titulo: 'Ventas atribuidas a 14 días' },
  { id: 'acos', nombre: 'ACoS', titulo: 'Gasto ÷ ventas' },
]

type ConCifras = { impresiones: number; clics: number; gasto: number; ventas: number; pedidos: number }
const div = (a: number, b: number) => (b > 0 ? a / b : null)
const metrica = (x: ConCifras, m: Metrica): number | null =>
  m === 'ctr' ? div(x.clics, x.impresiones) : m === 'cpc' ? div(x.gasto, x.clics) : m === 'acos' ? div(x.gasto, x.ventas) : x[m]

function ordenar<T extends ConCifras>(lista: readonly T[], orden: { por: Orden; desc: boolean }, texto: (x: T) => string, puja: (x: T) => number | null): T[] {
  const dir = orden.desc ? -1 : 1
  const v = (x: T): number | string => (orden.por === 'texto' ? texto(x).toLowerCase() : orden.por === 'puja' ? (puja(x) ?? -1) : (metrica(x, orden.por) ?? -1))
  return [...lista].sort((a, b) => {
    const x = v(a)
    const y = v(b)
    return (x < y ? -1 : x > y ? 1 : 0) * dir
  })
}

/** El ACoS de una fila: «sin venta» en rojo si gastó sin vender */
function Acos({ x }: { x: ConCifras }) {
  const a = div(x.gasto, x.ventas)
  if (a != null) return <>{porcentaje(a)}</>
  return x.gasto > 0 ? <span style={{ color: COLOR_ESTADO.rojo }}>sin venta</span> : <>—</>
}

const celda = 'border-t border-[var(--ls-linea)] px-2 py-[6px] text-right tabular-nums'

/**
 * UNA CAMPAÑA DE SPONSORED BRANDS O DISPLAY ABIERTA, EN SOLO LECTURA: sus palabras clave (Brands) o segmentaciones (Display: productos, categorías, audiencias) con las cifras del
 * periodo, y en Brands las búsquedas reales que la han activado. Las pujas se ven pero no se tocan aquí todavía.
 */
export function DetalleSbSd({ perfilId, campaignId, producto, dias, moneda }: { perfilId: string; campaignId: string; producto: 'sb' | 'sd'; dias: Periodo; moneda: string | null }) {
  const [detalle, setDetalle] = useState<Detalle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [orden, setOrden] = useState<{ por: Orden; desc: boolean }>({ por: 'gasto', desc: true })
  const [ordenTerminos, setOrdenTerminos] = useState<{ por: Orden; desc: boolean }>({ por: 'gasto', desc: true })
  const [verTodos, setVerTodos] = useState(false)
  const consulta = consultaDePeriodo(dias)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setDetalle(await llamar<Detalle>(`/api/ads/cuenta/sbsd/detalle?perfilId=${perfilId}&campaignId=${campaignId}&producto=${producto}&${consulta}`))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido leer la campaña.')
    } finally {
      setCargando(false)
    }
  }, [perfilId, campaignId, producto, consulta])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const objetivos = useMemo(() => (detalle ? ordenar(detalle.objetivos, orden, (o) => o.texto, (o) => o.puja) : []), [detalle, orden])
  const terminos = useMemo(() => (detalle ? ordenar(detalle.terminos, ordenTerminos, (t) => t.termino, () => null) : []), [detalle, ordenTerminos])
  const nombreObjetivos = producto === 'sb' ? 'Palabras clave' : 'Segmentaciones'

  const cabecera = (o: Orden, nombre: string, titulo: string | undefined, estado: { por: Orden; desc: boolean }, cambiar: (f: (p: { por: Orden; desc: boolean }) => { por: Orden; desc: boolean }) => void, alinear = 'text-right') => (
    <th key={o} title={titulo} className={`cursor-pointer select-none whitespace-nowrap px-2 py-[7px] font-semibold ${alinear}`} onClick={() => cambiar((p) => (p.por === o ? { por: o, desc: !p.desc } : { por: o, desc: o !== 'texto' }))}>
      {nombre} {estado.por === o && (estado.desc ? <ArrowDown className="inline h-3 w-3" /> : <ArrowUp className="inline h-3 w-3" />)}
    </th>
  )

  return (
    <div className="flex flex-col gap-3 border-t border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-bg)_75%,var(--ls-sup))] px-4 py-3 md:pl-[60px]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {detalle && (
          <span className="text-[11.5px] text-[var(--ls-t4)]">
            {detalle.objetivos.length} {nombreObjetivos.toLowerCase()} · cifras del {detalle.periodo.desde.split('-').reverse().slice(0, 2).join('/')} al {detalle.periodo.hasta.split('-').reverse().slice(0, 2).join('/')} · solo lectura
          </span>
        )}
        <button type="button" onClick={() => void cargar()} className="ml-auto inline-flex h-[28px] items-center gap-[6px] rounded-[8px] px-2 text-[12px] text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" title="Volver a leer">
          <RefreshCw className={`h-3 w-3 ${cargando ? 'animate-spin' : ''}`} /> Releer
        </button>
      </div>

      {error ? (
        <p className="text-[12.5px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>
      ) : !detalle ? (
        <p className="flex items-center gap-2 text-[12.5px] text-[var(--ls-t3)]"><Loader2 className="h-3 w-3 animate-spin" /> Leyendo la campaña…</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
            <div className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12.5px] font-semibold text-[var(--ls-t1)]">{nombreObjetivos}</div>
            {objetivos.length === 0 ? (
              <p className="px-3 py-2 text-[12px] text-[var(--ls-t4)]">Sin {nombreObjetivos.toLowerCase()} con cifras en este periodo.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-0 text-[12.5px]">
                  <thead>
                    <tr className="text-[11px] text-[var(--ls-t4)]">
                      {cabecera('texto', producto === 'sb' ? 'Palabra clave' : 'Segmentación', undefined, orden, setOrden, 'text-left pl-3')}
                      {cabecera('puja', 'Puja', 'La puja por clic de ahora en Amazon', orden, setOrden)}
                      {COLUMNAS.map((c) => cabecera(c.id, c.nombre, c.titulo, orden, setOrden))}
                    </tr>
                  </thead>
                  <tbody>
                    {objetivos.map((o) => (
                      <FilaDeObjetivo key={o.id} o={o} moneda={moneda} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {producto === 'sb' && (
            <div className="overflow-hidden rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
              <div className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12.5px] font-semibold text-[var(--ls-t1)]">Búsquedas que la han activado</div>
              {terminos.length === 0 ? (
                <p className="px-3 py-2 text-[12px] text-[var(--ls-t4)]">Sin búsquedas con clics en este periodo.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-0 text-[12.5px]">
                    <thead>
                      <tr className="text-[11px] text-[var(--ls-t4)]">
                        {cabecera('texto', 'Búsqueda', undefined, ordenTerminos, setOrdenTerminos, 'text-left pl-3')}
                        <th className="px-2 py-[7px] text-left font-semibold">Por la palabra</th>
                        {COLUMNAS.map((c) => cabecera(c.id, c.nombre, c.titulo, ordenTerminos, setOrdenTerminos))}
                      </tr>
                    </thead>
                    <tbody>
                      {(verTodos ? terminos : terminos.slice(0, 20)).map((t) => (
                        <FilaDeTermino key={`${t.keyword ?? ''}|${t.termino}`} t={t} moneda={moneda} />
                      ))}
                    </tbody>
                  </table>
                  {terminos.length > 20 && !verTodos && (
                    <button type="button" onClick={() => setVerTodos(true)} className="w-full border-t border-[var(--ls-linea)] py-2 text-[12px] font-medium text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
                      Ver las {terminos.length - 20} restantes
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Metricas({ x, moneda }: { x: ConCifras; moneda: string | null }) {
  const cpc = div(x.gasto, x.clics)
  return (
    <>
      <td className={`${celda} text-[var(--ls-t2)]`}>{entero(x.impresiones)}</td>
      <td className={`${celda} text-[var(--ls-t2)]`}>{entero(x.clics)}</td>
      <td className={`${celda} text-[var(--ls-t2)]`}>{porcentaje(div(x.clics, x.impresiones), 2)}</td>
      <td className={`${celda} text-[var(--ls-t2)]`}>{cpc == null ? '—' : dinero(cpc, moneda)}</td>
      <td className={`${celda} text-[var(--ls-t1)]`}>{dinero(x.gasto, moneda)}</td>
      <td className={`${celda} text-[var(--ls-t1)]`}>{entero(x.pedidos)}</td>
      <td className={`${celda} text-[var(--ls-t1)]`}>{dinero(x.ventas, moneda)}</td>
      <td className={`${celda} pr-3 font-semibold text-[var(--ls-t1)]`}>
        <Acos x={x} />
      </td>
    </>
  )
}

function FilaDeObjetivo({ o, moneda }: { o: ObjetivoDeCampanaSbSd; moneda: string | null }) {
  const apagada = o.estado != null && o.estado !== 'ENABLED'
  return (
    <tr className={`hover:[&>td]:bg-[var(--ls-sup2)] ${apagada ? 'opacity-55' : ''}`}>
      <td className="max-w-[340px] border-t border-[var(--ls-linea)] py-[6px] pl-3 pr-2">
        <div className="flex items-center gap-[7px]">
          <PuntoDeEstado estado={o.estado} />
          <span className="truncate font-medium text-[var(--ls-t1)]" title={`${o.texto} · ${textoDeEstado(o.estado)}`}>{o.texto}</span>
        </div>
        <div className="mt-[1px] pl-[15px] text-[10.5px] text-[var(--ls-t4)]">
          {TIPO_ES[o.tipo]}
          {o.coincidencia && ` · ${COINCIDENCIA_ES[o.coincidencia] ?? o.coincidencia}`}
        </div>
      </td>
      <td className={`${celda} text-[var(--ls-t2)]`}>{o.puja == null ? '—' : dinero(o.puja, moneda)}</td>
      <Metricas x={o} moneda={moneda} />
    </tr>
  )
}

function FilaDeTermino({ t, moneda }: { t: TerminoDeCampanaSb; moneda: string | null }) {
  return (
    <tr className="hover:[&>td]:bg-[var(--ls-sup2)]">
      <td className="max-w-[300px] border-t border-[var(--ls-linea)] py-[6px] pl-3 pr-2">
        <span className="block truncate font-medium text-[var(--ls-t1)]" title={t.termino}>{t.termino}</span>
      </td>
      <td className="max-w-[220px] border-t border-[var(--ls-linea)] px-2 py-[6px] text-[11.5px] text-[var(--ls-t3)]">
        <span className="block truncate" title={t.keyword ?? ''}>
          {t.keyword ?? '—'}
          {t.coincidencia && <span className="text-[var(--ls-t4)]"> · {COINCIDENCIA_ES[t.coincidencia] ?? t.coincidencia}</span>}
        </span>
      </td>
      <Metricas x={t} moneda={moneda} />
    </tr>
  )
}

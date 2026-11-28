'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Calculator, CheckSquare, Hourglass, Crown, ExternalLink, Minus, Pause, Play, Search, Square, Tag, X, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { Confirmacion } from '@/components/ui-ls/Confirmacion'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { ESTRATEGIAS, type Estrategia } from '@/lib/buybox/motor'
import type { CuentaBB, EventoBB, FilaBB } from '@/lib/buybox/tipos-ui'
import type { Oferta } from '@/lib/buybox/motor'
import { bandera, cx, dinero, EstadoBuyBox, hace, Interruptor, MargenTexto, NombreVendedor, nombrePais, Pastilla, pct, urlOfertas, urlProducto, urlVendedor, useVendedor, Valoracion } from './piezas'
import { FilaEvento } from './PestanaRegistro'
import { HistorialProducto } from './HistorialProducto'

type Filtro = 'todos' | 'nuestra' | 'otro' | 'ganables' | 'sin_remedio' | 'dinamicos' | 'sin_coste'

const POR_PAGINA = 80
const clave = (f: Pick<FilaBB, 'connectionId' | 'mkt' | 'sku'>) => `${f.connectionId}|${f.mkt}|${f.sku}`

function pasa(f: FilaBB, filtro: Filtro): boolean {
  switch (filtro) {
    case 'nuestra': return f.buybox === 'nuestra'
    case 'otro': return f.buybox === 'de_otro' || f.buybox === 'nadie'
    case 'ganables': return (f.buybox === 'de_otro' || f.buybox === 'nadie') && f.precioGanar != null && f.suelo != null && f.precioGanar >= f.suelo && (f.margenGanar ?? -1) > 0
    case 'sin_remedio': return (f.buybox === 'de_otro' || f.buybox === 'nadie') && f.precioGanar != null && f.suelo != null && f.precioGanar < f.suelo
    case 'dinamicos': return f.dinamico
    case 'sin_coste': return f.coste == null
    default: return true
  }
}

export function PestanaProductos({ filas, cuentas, cliente, alCambiar }: { filas: FilaBB[]; cuentas: CuentaBB[]; cliente: string; alCambiar: () => void }) {
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [pais, setPais] = useState('todos')
  const [marca, setMarca] = useState('todas')
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [abierta, setAbierta] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmar, setConfirmar] = useState<null | { titulo: string; descripcion: string; accion: () => Promise<void> }>(null)
  // Cambios optimistas mientras el servidor contesta y se recarga
  const [local, setLocal] = useState<Record<string, Partial<FilaBB>>>({})
  const conLocal = useMemo(() => filas.map((f) => (local[clave(f)] ? { ...f, ...local[clave(f)] } : f)), [filas, local])
  useEffect(() => setLocal({}), [filas])

  const paises = useMemo(() => [...new Set(filas.map((f) => f.mkt))], [filas])
  const marcas = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of filas) { const k = f.marca?.trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1) }
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [filas])
  const base = conLocal.filter((f) => (pais === 'todos' || f.mkt === pais) && (marca === 'todas' || (f.marca?.trim() ?? '') === marca))
  const cuentasFiltro = useMemo(() => {
    const r = {} as Record<Filtro, number>
    for (const k of ['todos', 'nuestra', 'otro', 'ganables', 'sin_remedio', 'dinamicos', 'sin_coste'] as Filtro[]) r[k] = base.filter((f) => pasa(f, k)).length
    return r
  }, [base])
  const t = texto.trim().toLowerCase()
  const visibles = useMemo(
    () => base
      .filter((f) => pasa(f, filtro) && (!t || [f.sku, f.asin, f.titulo, f.marca, f.vendedorBuybox].some((x) => x?.toLowerCase().includes(t))))
      .sort((a, b) => Number(b.dinamico) - Number(a.dinamico) || orden(a) - orden(b) || (b.margenGanar ?? -999) - (a.margenGanar ?? -999)),
    [base, filtro, t],
  )
  const enPantalla = visibles.slice(0, pagina * POR_PAGINA)
  const filaAbierta = abierta ? conLocal.find((f) => clave(f) === abierta) ?? null : null

  async function guardar(cuerpo: { connectionId: string; items?: Array<{ mkt: string; sku: string }>; marca?: string; todos?: boolean; mkt?: string; cambios: Record<string, unknown> }, ok: string) {
    setGuardando(true)
    try {
      const r = await fetch('/api/buybox/productos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente, ...cuerpo }) })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      toast.success(ok.replace('{n}', String(j.productos)))
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido guardar')
    } finally {
      setGuardando(false)
    }
  }

  /** Cambia unos productos (agrupados por cuenta) */
  async function cambiar(lista: FilaBB[], cambios: Record<string, unknown>, ok: string) {
    const patch: Record<string, Partial<FilaBB>> = {}
    for (const f of lista) patch[clave(f)] = cambios as Partial<FilaBB>
    setLocal((l) => ({ ...l, ...patch }))
    const porCuenta = new Map<string, FilaBB[]>()
    for (const f of lista) porCuenta.set(f.connectionId, [...(porCuenta.get(f.connectionId) ?? []), f])
    for (const [connectionId, fs] of porCuenta) await guardar({ connectionId, items: fs.map((f) => ({ mkt: f.mkt, sku: f.sku })), cambios }, ok)
  }

  const seleccion = conLocal.filter((f) => elegidas.has(clave(f)))
  const todasMarcadas = enPantalla.length > 0 && enPantalla.every((f) => elegidas.has(clave(f)))
  const cuentaUnica = cuentas.length === 1 ? cuentas[0].connectionId : null

  return (
    <div className="min-w-0 space-y-3">
      {/* ---------------- filtros ---------------- */}
      <div className="flex min-w-0 flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
        <Segmentado
          etiqueta="Qué productos ver"
          tamano="sm"
          opciones={[
            { id: 'todos', texto: 'Todos', cuenta: cuentasFiltro.todos },
            { id: 'nuestra', texto: 'La tenemos', cuenta: cuentasFiltro.nuestra },
            { id: 'otro', texto: 'La tiene otro', cuenta: cuentasFiltro.otro },
            { id: 'ganables', texto: 'Ganables con margen', cuenta: cuentasFiltro.ganables },
            { id: 'sin_remedio', texto: 'Sin remedio', cuenta: cuentasFiltro.sin_remedio },
            { id: 'dinamicos', texto: 'Dinámicos', cuenta: cuentasFiltro.dinamicos },
            { id: 'sin_coste', texto: 'Sin coste', cuenta: cuentasFiltro.sin_coste },
          ]}
          valor={filtro}
          onCambio={(v) => { setFiltro(v); setPagina(1) }}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {paises.length > 1 && (
            <select value={pais} onChange={(e) => { setPais(e.target.value); setPagina(1) }} aria-label="País" className="h-9 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 text-[13px] text-[var(--ls-t1)]">
              <option value="todos">Todos los países</option>
              {paises.map((m) => <option key={m} value={m}>{nombrePais(m)}</option>)}
            </select>
          )}
          {marcas.length > 0 && (
            <select value={marca} onChange={(e) => { setMarca(e.target.value); setPagina(1) }} aria-label="Marca" className="h-9 max-w-[180px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 text-[13px] text-[var(--ls-t1)]">
              <option value="todas">Todas las marcas</option>
              {marcas.map(([m, n]) => <option key={m} value={m}>{m} ({n})</option>)}
            </select>
          )}
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" />
            <input value={texto} onChange={(e) => { setTexto(e.target.value); setPagina(1) }} placeholder="SKU, ASIN, nombre, vendedor" aria-label="Buscar" className="h-9 w-[230px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-3 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
          </label>
        </div>
      </div>

      {/* ---------------- acciones en bloque ---------------- */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2">
        <Zap className="h-4 w-4 text-[var(--ls-mod-marketing)]" aria-hidden />
        <span className="text-[12.5px] text-[var(--ls-t3)]">Precio dinámico:</span>
        {seleccion.length > 0 ? (
          <>
            <b className="text-[12.5px] text-[var(--ls-t1)]">{seleccion.length} marcados</b>
            <Boton tamano="sm" icono={Play} disabled={guardando} onClick={() => void cambiar(seleccion, { dinamico: true }, 'Dinámico encendido en {n} productos')}>Activar</Boton>
            <Boton tamano="sm" variante="fantasma" icono={Pause} disabled={guardando} onClick={() => void cambiar(seleccion, { dinamico: false }, 'Dinámico apagado en {n} productos')}>Desactivar</Boton>
            <select aria-label="Estrategia de los marcados" defaultValue="" onChange={(e) => { if (e.target.value) void cambiar(seleccion, { estrategia: e.target.value }, 'Estrategia cambiada en {n} productos'); e.target.value = '' }} className="h-8 rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 text-[12.5px] text-[var(--ls-t1)]">
              <option value="">Estrategia…</option>
              {(Object.keys(ESTRATEGIAS) as Estrategia[]).map((k) => <option key={k} value={k}>{ESTRATEGIAS[k].nombre}</option>)}
            </select>
            <button type="button" onClick={() => setElegidas(new Set())} className="ml-1 text-[12px] text-[var(--ls-t4)] hover:text-[var(--ls-t1)]">Quitar selección</button>
          </>
        ) : (
          <span className="text-[12.5px] text-[var(--ls-t4)]">marca productos en la tabla, o</span>
        )}
        <span className="mx-1 h-4 w-px bg-[var(--ls-linea2)]" aria-hidden />
        {marca !== 'todas' && cuentaUnica && (
          <Boton tamano="sm" variante="secundario" icono={Tag} disabled={guardando} onClick={() => setConfirmar({ titulo: `Activar el dinámico de toda la marca «${marca}»`, descripcion: `Se enciende el precio dinámico en todos los productos de ${marca}${pais !== 'todos' ? ` en ${nombrePais(pais)}` : ' en todos los países'}. El motor empezará a moverlos en el próximo minuto, siempre entre su suelo y su techo.`, accion: () => guardar({ connectionId: cuentaUnica, marca, mkt: pais !== 'todos' ? pais : undefined, cambios: { dinamico: true } }, 'Dinámico encendido en {n} productos de la marca') })}>
            Activar toda la marca
          </Boton>
        )}
        {cuentaUnica && (
          <>
            <Boton tamano="sm" variante="secundario" icono={Zap} disabled={guardando} onClick={() => setConfirmar({ titulo: 'Activar el dinámico en TODOS los productos', descripcion: `Se enciende el precio dinámico en los ${filas.length.toLocaleString('es-ES')} productos vigilados${pais !== 'todos' ? ` de ${nombrePais(pais)}` : ''}. Los que no tengan coste no se tocarán (sin suelo no se mueven).`, accion: () => guardar({ connectionId: cuentaUnica, todos: true, mkt: pais !== 'todos' ? pais : undefined, cambios: { dinamico: true } }, 'Dinámico encendido en {n} productos') })}>
              Activar todos
            </Boton>
            <Boton tamano="sm" variante="fantasma" icono={Pause} disabled={guardando} onClick={() => setConfirmar({ titulo: 'Apagar el dinámico en todos', descripcion: 'Los precios se quedan como estén ahora mismo y el motor deja de moverlos.', accion: () => guardar({ connectionId: cuentaUnica, todos: true, mkt: pais !== 'todos' ? pais : undefined, cambios: { dinamico: false } }, 'Dinámico apagado en {n} productos') })}>
              Apagar todos
            </Boton>
          </>
        )}
      </div>

      {/* ---------------- tabla ---------------- */}
      <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] border-collapse text-[13px]">
            <thead className="bg-[var(--ls-sup2)] text-[11.5px] font-medium text-[var(--ls-t4)]">
              <tr className="border-b border-[var(--ls-linea)]">
                <th className="w-10 px-3 py-3 text-left">
                  <button type="button" aria-label="Marcar los de la página" onClick={() => setElegidas((s) => { const n = new Set(s); if (todasMarcadas) enPantalla.forEach((f) => n.delete(clave(f))); else enPantalla.forEach((f) => n.add(clave(f))); return n })}>
                    {todasMarcadas ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-marketing)]" /> : <Square className="h-4 w-4" />}
                  </button>
                </th>
                <th className="px-2 py-3 text-left">Producto</th>
                <th className="px-2 py-3 text-left">Buy Box</th>
                <th className="px-2 py-3 text-right" title="Nuestro precio de venta, con IVA">Nuestro</th>
                <th className="px-2 py-3 text-right" title="A qué precio la ganaríamos y qué margen dejaría">Para ganar</th>
                <th className="px-2 py-3 text-right" title="Margen por unidad al precio de hoy">Margen hoy</th>
                <th className="px-2 py-3 text-right" title="Entre estos dos se mueve el motor. «auto» = calculados por el margen mínimo">Suelo · techo</th>
                <th className="px-2 py-3 text-left">Estrategia</th>
                <th className="px-2 py-3 text-center">Dinámico</th>
                <th className="px-3 py-3 text-left">Lo último del motor</th>
              </tr>
            </thead>
            <tbody>
              {enPantalla.map((f) => {
                const k = clave(f)
                return (
                  <tr key={k} onClick={() => setAbierta(k)} className={cx('cursor-pointer border-b border-[var(--ls-linea)] transition-colors last:border-b-0 hover:bg-[var(--ls-sup3)]', elegidas.has(k) && 'bg-[var(--ls-sel)] hover:bg-[var(--ls-sel)]')}>
                    <td className="px-3 py-2" onClick={(e) => { e.stopPropagation(); setElegidas((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n }) }}>
                      {elegidas.has(k) ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-marketing)]" /> : <Square className="h-4 w-4 text-[var(--ls-t4)]" />}
                    </td>
                    <td className="max-w-[360px] px-2 py-[9px]">
                      <span className="flex min-w-0 items-center gap-3">
                        <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={42} redondeo={8} titulo={f.titulo ?? f.sku} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-[var(--ls-t1)]" title={f.titulo ?? undefined}>{f.titulo ?? f.sku}</span>
                          <span className="block truncate font-mono text-[11px] text-[var(--ls-t4)]">{bandera(f.mkt)} {f.asin ?? '—'} · {f.sku}</span>
                          <span className="block truncate text-[11px] text-[var(--ls-t4)]">{[f.marca, f.canal, f.stock ? `${f.stock} uds` : 'sin stock', f.competidores != null ? `${f.competidores} rivales` : null].filter(Boolean).join(' · ')}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <EstadoBuyBox f={f} />
                      {f.precioBuybox != null && f.buybox !== 'nuestra' && <span className="mt-1 block text-[11.5px] tabular-nums text-[var(--ls-t3)]">{dinero(f.precioBuybox, f.moneda)}{f.envioBuybox ? ` + ${dinero(f.envioBuybox, f.moneda)}` : ''}</span>}
                      {f.vendedorBuybox && f.buybox === 'de_otro' && <NombreVendedor id={f.vendedorBuybox} className="mt-0.5 block max-w-[160px] truncate text-[11px] text-[var(--ls-t4)]" />}
                      {f.buybox === 'nuestra' && f.buyboxDesde && <span className="mt-1 block text-[11px] text-[var(--ls-t4)]">desde {hace(f.buyboxDesde).replace('hace ', '')}</span>}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums font-medium text-[var(--ls-t1)]">{dinero(f.precio, f.moneda)}</td>
                    <td className="px-2 py-2 text-right">
                      {f.buybox === 'nuestra' ? <span className="text-[12px] text-[var(--ls-e-verde)]">ya es nuestra</span> : (
                        <>
                          <span className="block tabular-nums text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</span>
                          <MargenTexto importe={f.margenGanar} pctV={f.margenGanarPct} moneda={f.moneda} className="text-[11.5px]" />
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right"><MargenTexto importe={f.margenActual} pctV={f.margenActualPct} moneda={f.moneda} /></td>
                    <td className="px-2 py-2 text-right text-[12px] tabular-nums">
                      {f.suelo == null ? <span className="text-[var(--ls-e-ambar)]" title="Sin coste no hay suelo: el motor no toca este producto">sin suelo</span> : (
                        <>
                          <span className="text-[var(--ls-t2)]">{dinero(f.suelo, f.moneda)}</span>
                          <span className="text-[var(--ls-t4)]"> · </span>
                          <span className="text-[var(--ls-t2)]">{dinero(f.techo, f.moneda)}</span>
                          {(f.sueloAuto || f.techoAuto) && <span className="ml-1 rounded-[4px] bg-[var(--ls-sup3)] px-1 text-[10px] text-[var(--ls-t4)]">auto</span>}
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                      <select value={f.estrategia} onChange={(e) => void cambiar([f], { estrategia: e.target.value }, 'Estrategia cambiada')} aria-label="Estrategia" title={ESTRATEGIAS[f.estrategia].explicacion} className="h-8 rounded-[8px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-1.5 text-[12px] text-[var(--ls-t1)]">
                        {(Object.keys(ESTRATEGIAS) as Estrategia[]).map((x) => <option key={x} value={x}>{ESTRATEGIAS[x].nombre}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                      <span className="inline-flex"><Interruptor valor={f.dinamico} etiqueta={f.dinamico ? 'Apagar el dinámico' : 'Encender el dinámico'} onCambio={(v) => void cambiar([f], { dinamico: v }, v ? 'Dinámico encendido' : 'Dinámico apagado')} /></span>
                    </td>
                    <td className="max-w-[260px] px-3 py-2"><Decision f={f} /></td>
                  </tr>
                )
              })}
              {enPantalla.length === 0 && (
                <tr><td colSpan={10} className="px-4 py-10 text-center text-[13px] text-[var(--ls-t4)]">Ningún producto con estos filtros.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {visibles.length > enPantalla.length && (
          <div className="border-t border-[var(--ls-linea)] p-3 text-center">
            <Boton variante="fantasma" onClick={() => setPagina((p) => p + 1)}>Ver {Math.min(POR_PAGINA, visibles.length - enPantalla.length)} más (quedan {(visibles.length - enPantalla.length).toLocaleString('es-ES')})</Boton>
          </div>
        )}
      </div>

      {filaAbierta && <FichaProducto f={filaAbierta} cliente={cliente} cuentas={cuentas} onCerrar={() => setAbierta(null)} onGuardar={(cambios) => cambiar([filaAbierta], cambios, 'Guardado')} />}

      {confirmar && (
        <Confirmacion abierto onCambio={(a) => { if (!a) setConfirmar(null) }} titulo={confirmar.titulo} descripcion={confirmar.descripcion} textoConfirmar="Sí, hacerlo" onConfirmar={async () => { await confirmar.accion(); setConfirmar(null) }} />
      )}
    </div>
  )
}

const ORDEN_BB: Record<string, number> = { de_otro: 0, nadie: 1, nuestra: 2, desconocido: 3 }
const orden = (f: FilaBB) => (f.buybox == null ? 4 : ORDEN_BB[f.buybox] ?? 3)

function Decision({ f }: { f: FilaBB }) {
  const icono = f.decision === 'bajar' ? <ArrowDown className="h-3.5 w-3.5 text-[var(--ls-e-azul)]" /> : f.decision === 'subir' ? <ArrowUp className="h-3.5 w-3.5 text-[var(--ls-e-verde)]" /> : f.decision === 'fallo' ? <AlertTriangle className="h-3.5 w-3.5 text-[var(--ls-e-rojo)]" /> : f.decision === 'esperando' || f.decision === 'pendiente' ? <Hourglass className="h-3.5 w-3.5 text-[var(--ls-e-ambar)]" /> : <Minus className="h-3.5 w-3.5 text-[var(--ls-t4)]" />
  return (
    <span className="flex min-w-0 items-start gap-1.5" title={f.motivo ?? undefined}>
      <span className="mt-[2px] shrink-0">{icono}</span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-[12px] leading-[1.35] text-[var(--ls-t3)]">{f.error ?? f.motivo ?? (f.leidoAt ? '—' : 'Pendiente de la primera lectura')}</span>
        {f.leidoAt && <span className="block text-[10.5px] text-[var(--ls-t4)]">leído {hace(f.leidoAt)}</span>}
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* La ficha de un producto                                              */
/* ------------------------------------------------------------------ */

function FichaProducto({ f, cliente, cuentas, onCerrar, onGuardar }: { f: FilaBB; cliente: string; cuentas: CuentaBB[]; onCerrar: () => void; onGuardar: (c: Record<string, unknown>) => Promise<void> }) {
  const [suelo, setSuelo] = useState(f.sueloAuto ? '' : String(f.suelo ?? ''))
  const [techo, setTecho] = useState(f.techoAuto ? '' : String(f.techo ?? ''))
  const [margen, setMargen] = useState(f.margenMinPct != null ? String(f.margenMinPct) : '')
  const [coste, setCoste] = useState(f.costeOrigen === 'manual' ? String(f.coste ?? '') : '')
  const [eventos, setEventos] = useState<EventoBB[] | null>(null)
  const cfg = cuentas.find((c) => c.connectionId === f.connectionId)?.config
  useEffect(() => {
    void fetch(`/api/buybox/eventos?cliente=${cliente}&sku=${encodeURIComponent(f.sku)}`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setEventos((j.eventos ?? []).filter((e: EventoBB) => e.mkt === f.mkt))).catch(() => setEventos([]))
  }, [cliente, f.sku, f.mkt])

  // Las ofertas no vienen en la lista (pesan mucho): se piden al abrir la ficha
  const [ofertas, setOfertas] = useState<Oferta[] | null>(null)
  useEffect(() => {
    setOfertas(null)
    void fetch(`/api/buybox/ofertas?cliente=${cliente}&c=${f.connectionId}&mkt=${encodeURIComponent(f.mkt)}&sku=${encodeURIComponent(f.sku)}`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setOfertas(j.ofertas ?? [])).catch(() => setOfertas([]))
  }, [cliente, f.connectionId, f.mkt, f.sku, f.leidoAt])

  // El desglose en la moneda del país, con las mismas cuentas que el motor (IVA del país o de la cuenta, comisiones con o sin IVA, otras tarifas)
  const iva = f.calc.ivaPct
  const desglose = (precio: number | null) => {
    const c = f.calc.costeLocal
    if (precio == null || !(precio > 0) || c == null || f.feeRefPct == null) return null
    const base = precio / (1 + iva / 100)
    const factor = f.calc.comisionesConIva ? 1 / (1 + iva / 100) : 1
    const comision = f.feeRefPct * precio * factor
    const fba = f.canal === 'FBA' ? (f.feeFba ?? 0) * factor : 0
    const otras = (f.calc.otras ?? 0) * factor
    const envio = f.canal !== 'FBA' ? (f.calc.envioFbm ?? 0) : 0
    const margen = base - c - comision - fba - otras - envio
    return { precio, iva: precio - base, coste: c, comision, fba, otras, envio, margen, pct: base > 0 ? (margen / base) * 100 : 0 }
  }
  const dHoy = desglose(f.precio)
  const dGanar = f.buybox !== 'nuestra' ? desglose(f.precioGanar) : null

  // SIMULADOR: ¿y si lo pongo a X? Margen, si ganaría (comparando con el envío incluido) y en qué puesto quedaría
  const [sim, setSim] = useState('')
  const precioSim = sim.trim() === '' ? null : Number(sim.replace(',', '.'))
  const dSim = precioSim != null && Number.isFinite(precioSim) ? desglose(precioSim) : null
  const simulacion = (() => {
    if (precioSim == null || !Number.isFinite(precioSim) || precioSim <= 0) return null
    const nuestroEnvio = (ofertas ?? []).find((o) => o.n)?.e ?? 0
    const total = precioSim + nuestroEnvio
    const rivales = (ofertas ?? []).filter((o) => !o.n && o.p != null).map((o) => (o.p ?? 0) + (o.e ?? 0))
    const puesto = 1 + rivales.filter((x) => x < total - 0.004).length
    const bb = f.precioBuybox != null ? f.precioBuybox + (f.envioBuybox ?? 0) : null
    return {
      puesto, de: rivales.length + 1,
      ganaria: bb == null ? null : f.buybox === 'nuestra' ? total <= (f.foep ?? Infinity) : total < bb,
      bajoSuelo: f.suelo != null && precioSim < f.suelo,
      sobreTecho: f.techo != null && precioSim > f.techo,
    }
  })()

  return (
    <PanelLateral
      abierto
      onCambio={(a) => { if (!a) onCerrar() }}
      titulo={f.titulo ?? f.sku}
      descripcion={`${nombrePais(f.mkt)} · ${f.asin ?? '—'} · ${f.sku}`}
      acento="marketing"
      ancho={760}
      acciones={<Interruptor valor={f.dinamico} etiqueta="Precio dinámico" onCambio={(v) => void onGuardar({ dinamico: v })} />}
    >
      <div className="space-y-4 text-[13px]">
        <div className="flex items-start gap-4">
          <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={96} redondeo={12} titulo={f.titulo ?? f.sku} />
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2"><EstadoBuyBox f={f} />{f.dinamico && <Pastilla tono="naranja"><Zap className="h-3 w-3" />Dinámico · {ESTRATEGIAS[f.estrategia].nombre}</Pastilla>}</div>
            <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">{f.motivo ?? 'Sin decisión todavía'}</p>
            {f.asin && (
              <p className="flex flex-wrap gap-3 text-[12px]">
                <a href={urlProducto(f.mkt, f.asin)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--ls-acc)] hover:underline">Ficha en Amazon <ExternalLink className="h-3 w-3" /></a>
                <a href={urlOfertas(f.mkt, f.asin)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--ls-acc)] hover:underline">Todas las ofertas <ExternalLink className="h-3 w-3" /></a>
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Dato t="Nuestro precio" v={dinero(f.precio, f.moneda)} />
          <Dato t={f.buybox === 'nuestra' ? 'Hasta dónde subir (FOEP)' : 'Para ganar'} v={f.buybox === 'nuestra' ? dinero(f.foep, f.moneda) : dinero(f.precioGanar, f.moneda)} />
          <Dato t="Buy Box" v={dinero(f.precioBuybox, f.moneda)} />
          <Dato t="Margen hoy" v={<MargenTexto importe={f.margenActual} pctV={f.margenActualPct} moneda={f.moneda} />} />
          <Dato t="Margen si gana" v={f.buybox === 'nuestra' ? '—' : <MargenTexto importe={f.margenGanar} pctV={f.margenGanarPct} moneda={f.moneda} />} />
          <Dato t="Hoy con la Buy Box" v={f.diaLecturas ? pct((f.diaGanadas / f.diaLecturas) * 100, 0) : '—'} />
        </div>

        <HistorialProducto f={f} cliente={cliente} />

        {(dHoy || dGanar) && (
          <div className="rounded-[12px] border border-[var(--ls-linea)]">
            <p className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12px] font-medium text-[var(--ls-t2)]">De dónde sale el margen</p>
            <table className="w-full text-[12.5px] tabular-nums">
              <thead><tr className="text-[11px] text-[var(--ls-t4)]"><th className="px-3 py-1 text-left font-normal" />{dHoy && <th className="px-3 py-1 text-right font-normal">Hoy</th>}{dGanar && <th className="px-3 py-1 text-right font-normal">Si gana</th>}</tr></thead>
              <tbody>
                {([['Precio', 'precio', 1], [`IVA (${iva} %)`, 'iva', -1], ['Coste', 'coste', -1], [`Comisión (${pct((f.feeRefPct ?? 0) * 100, 1)})`, 'comision', -1], ['Tarifa FBA', 'fba', -1], ['Otras tarifas', 'otras', -1], ['Envío propio', 'envio', -1]] as Array<[string, keyof NonNullable<typeof dHoy>, number]>).map(([t, k, signo]) => (
                  <tr key={k} className="border-t border-[var(--ls-linea)]">
                    <td className="px-3 py-1.5 text-[var(--ls-t3)]">{t}</td>
                    {dHoy && <td className="px-3 py-1.5 text-right text-[var(--ls-t2)]">{signo < 0 && dHoy[k] ? '−' : ''}{dinero(dHoy[k], f.moneda)}</td>}
                    {dGanar && <td className="px-3 py-1.5 text-right text-[var(--ls-t2)]">{signo < 0 && dGanar[k] ? '−' : ''}{dinero(dGanar[k], f.moneda)}</td>}
                  </tr>
                ))}
                <tr className="border-t border-[var(--ls-linea2)] font-semibold">
                  <td className="px-3 py-1.5 text-[var(--ls-t1)]">Margen</td>
                  {dHoy && <td className="px-3 py-1.5 text-right" style={{ color: dHoy.margen < 0 ? 'var(--ls-e-rojo)' : 'var(--ls-e-verde)' }}>{dinero(dHoy.margen, f.moneda)}</td>}
                  {dGanar && <td className="px-3 py-1.5 text-right" style={{ color: dGanar.margen < 0 ? 'var(--ls-e-rojo)' : 'var(--ls-e-verde)' }}>{dinero(dGanar.margen, f.moneda)}</td>}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="space-y-2 rounded-[12px] border border-[var(--ls-linea)] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ls-t2)]"><Calculator className="h-3.5 w-3.5 text-[var(--ls-t4)]" />¿Y si lo pongo a…?</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative flex items-center">
              <input value={sim} onChange={(e) => setSim(e.target.value)} inputMode="decimal" placeholder={f.precio != null ? f.precio.toFixed(2) : '0,00'} className="h-9 w-[130px] rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] pl-3 pr-10 text-[13px] tabular-nums text-[var(--ls-t1)]" aria-label="Precio a simular" />
              <span className="pointer-events-none absolute right-3 text-[11.5px] text-[var(--ls-t4)]">{f.moneda}</span>
            </label>
            {simulacion ? (
              <span className="flex flex-wrap items-center gap-2 text-[12.5px]">
                {dSim ? <MargenTexto importe={Math.round(dSim.margen * 100) / 100} pctV={Math.round(dSim.pct * 10) / 10} moneda={f.moneda} /> : <span className="text-[var(--ls-t4)]">sin coste o comisiones: no hay margen</span>}
                {simulacion.ganaria != null && <Pastilla tono={simulacion.ganaria ? 'verde' : 'rojo'}>{simulacion.ganaria ? (f.buybox === 'nuestra' ? 'Mantendría la Buy Box' : 'Ganaría por precio') : 'No ganaría por precio'}</Pastilla>}
                {ofertas && ofertas.length > 0 && <span className="text-[var(--ls-t3)]">Puesto {simulacion.puesto} de {simulacion.de}</span>}
                {simulacion.bajoSuelo && <Pastilla tono="ambar">Por debajo del suelo</Pastilla>}
                {simulacion.sobreTecho && <Pastilla tono="ambar">Por encima del techo</Pastilla>}
              </span>
            ) : <span className="text-[12px] text-[var(--ls-t4)]">Escribe un precio y verás el margen, si ganaría y en qué puesto quedaría. No cambia nada en Amazon.</span>}
          </div>
        </div>

        <div className="space-y-3 rounded-[12px] border border-[var(--ls-linea)] p-3">
          <p className="text-[12px] font-medium text-[var(--ls-t2)]">Reglas de este producto</p>
          <label className="block">
            <span className="text-[11.5px] text-[var(--ls-t4)]">Estrategia</span>
            <select value={f.estrategia} onChange={(e) => void onGuardar({ estrategia: e.target.value })} className="mt-1 h-9 w-full rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 text-[13px] text-[var(--ls-t1)]">
              {(Object.keys(ESTRATEGIAS) as Estrategia[]).map((x) => <option key={x} value={x}>{ESTRATEGIAS[x].nombre}</option>)}
            </select>
            <span className="mt-1 block text-[11.5px] leading-[1.4] text-[var(--ls-t4)]">{ESTRATEGIAS[f.estrategia].explicacion}</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Campo t={`Suelo (${f.moneda})`} valor={suelo} onCambio={setSuelo} placeholder={f.sueloAuto && f.suelo != null ? `auto: ${f.suelo.toFixed(2)}` : 'automático'} ayuda="Vacío = automático (el precio al que el margen es el mínimo)" />
            <Campo t={`Techo (${f.moneda})`} valor={techo} onCambio={setTecho} placeholder={f.techoAuto && f.techo != null ? `auto: ${f.techo.toFixed(2)}` : 'automático'} ayuda="Vacío = automático" />
            <Campo t="Margen mínimo (%)" valor={margen} onCambio={setMargen} placeholder={`de la cuenta: ${cfg?.margenMinPct ?? 10}`} ayuda="Vacío = el de la cuenta" />
            <Campo t="Coste por unidad (€)" valor={coste} onCambio={setCoste} placeholder={f.costeOrigen === 'sellerboard' ? `Sellerboard: ${f.coste?.toFixed(2)}` : 'sin coste'} ayuda={f.costeOrigen === 'sellerboard' ? 'Vacío = el de Productos (Sellerboard)' : 'Ponlo aquí o en Productos de Sellerboard'} />
          </div>
          <div className="flex justify-end">
            <Boton variante="primario" onClick={() => void onGuardar({
              sueloAuto: suelo.trim() === '', suelo: suelo.trim() === '' ? null : Number(suelo.replace(',', '.')),
              techoAuto: techo.trim() === '', techo: techo.trim() === '' ? null : Number(techo.replace(',', '.')),
              margenMinPct: margen.trim() === '' ? null : Number(margen.replace(',', '.')),
              coste: coste.trim() === '' ? null : Number(coste.replace(',', '.')),
            })}>Guardar reglas</Boton>
          </div>
        </div>

        <div className="rounded-[12px] border border-[var(--ls-linea)]">
          <p className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12px] font-medium text-[var(--ls-t2)]">Ofertas ahora{ofertas ? ` (${ofertas.length})` : ''}</p>
          <table className="w-full text-[12.5px] tabular-nums">
            <tbody>
              {[...(ofertas ?? [])].sort((a, b) => (a.p ?? 0) + (a.e ?? 0) - ((b.p ?? 0) + (b.e ?? 0))).map((o) => (
                <tr key={o.v} className={cx('border-b border-[var(--ls-linea)] last:border-b-0', o.n && 'bg-[var(--ls-sel)]')}>
                  <td className="px-3 py-1.5">{o.g && <Crown className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-[var(--ls-mod-marketing)]" />}{o.n ? <b className="text-[var(--ls-t1)]">Nosotros</b> : <OfertaVendedor mkt={f.mkt} id={o.v} />}</td>
                  <td className="px-3 py-1.5 text-[var(--ls-t3)]">{o.c}</td>
                  <td className="px-3 py-1.5 text-right text-[var(--ls-t1)]">{dinero(o.p, f.moneda)}</td>
                  <td className="px-3 py-1.5 text-right text-[var(--ls-t4)]">{o.e ? `+ ${dinero(o.e, f.moneda)}` : ''}</td>
                </tr>
              ))}
              {ofertas == null && <tr><td className="px-3 py-4 text-center text-[var(--ls-t4)]">Cargando…</td></tr>}
              {ofertas?.length === 0 && <tr><td className="px-3 py-4 text-center text-[var(--ls-t4)]">Sin ofertas leídas{f.precioOrigen === 'listing' ? ' (nuestra oferta no está entre las 20 más baratas de Amazon)' : ''}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="rounded-[12px] border border-[var(--ls-linea)]">
          <p className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12px] font-medium text-[var(--ls-t2)]">Historial de este producto</p>
          <ul className="divide-y divide-[var(--ls-linea)]">
            {eventos == null && <li className="px-3 py-4 text-center text-[var(--ls-t4)]">Cargando…</li>}
            {eventos?.map((e) => <FilaEvento key={e.id} e={e} compacta sinProducto />)}
            {eventos?.length === 0 && <li className="px-3 py-4 text-center text-[var(--ls-t4)]">Sin movimientos todavía</li>}
          </ul>
        </div>
      </div>
    </PanelLateral>
  )
}

function OfertaVendedor({ mkt, id }: { mkt: string; id: string }) {
  const v = useVendedor(id)
  return (
    <span className="inline-flex flex-col">
      <a href={urlVendedor(mkt, id)} target="_blank" rel="noreferrer" className="text-[12.5px] text-[var(--ls-acc)] hover:underline">{v?.nombre ?? <span className="font-mono text-[11.5px]">{id}</span>}</a>
      <Valoracion v={v} />
    </span>
  )
}

function Dato({ t, v }: { t: string; v: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2">
      <p className="truncate text-[11px] text-[var(--ls-t4)]">{t}</p>
      <p className="truncate text-[14px] font-semibold tabular-nums text-[var(--ls-t1)]">{v}</p>
    </div>
  )
}

function Campo({ t, valor, onCambio, placeholder, ayuda }: { t: string; valor: string; onCambio: (v: string) => void; placeholder?: string; ayuda?: string }) {
  return (
    <label className="block min-w-0">
      <span className="text-[11.5px] text-[var(--ls-t4)]">{t}</span>
      <span className="relative mt-1 flex items-center">
        <input value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} inputMode="decimal" className="h-9 w-full rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 pr-7 text-[13px] tabular-nums text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
        {valor && <button type="button" onClick={() => onCambio('')} aria-label="Volver a automático" className="absolute right-1.5 text-[var(--ls-t4)] hover:text-[var(--ls-t1)]"><X className="h-3.5 w-3.5" /></button>}
      </span>
      {ayuda && <span className="mt-1 block text-[11px] leading-[1.35] text-[var(--ls-t4)]">{ayuda}</span>}
    </label>
  )
}

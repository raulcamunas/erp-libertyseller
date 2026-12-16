'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, Bot, Calculator, CheckSquare, Download, Hourglass, Crown, ExternalLink, Minus, Pause, Play, Search, ShieldAlert, Square, Tag, Undo2, X, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { Confirmacion } from '@/components/ui-ls/Confirmacion'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { ESTRATEGIAS, type Estrategia } from '@/lib/buybox/motor'
import type { CuentaBB, EventoBB, FilaBB } from '@/lib/buybox/tipos-ui'
import type { Oferta } from '@/lib/buybox/motor'
import { bandera, cx, dinero, EstadoBuyBox, hace, Interruptor, MargenTexto, NombreVendedor, nombrePais, Pastilla, pct, urlOfertas, urlProducto, urlVendedor, useTextoMotor, useVendedor, Valoracion } from './piezas'
import { FilaEvento } from './PestanaRegistro'
import { HistorialProducto } from './HistorialProducto'
import { nombreRegla } from '@/lib/buybox/regla-amazon-puro'
import { cortoEnLinea, cuotaDia, distanciaPct, enReparto, FILTROS_DECIDIR, FILTROS_MAPA, huecoSubida, noEsElPrecio, pasaFiltro, porQueNoEsPrecio, TEXTO_FILTRO, TEXTO_POR_QUE, TODOS_LOS_FILTROS, type FiltroBB, type Hueco } from '@/lib/buybox/decisiones'

type Filtro = FiltroBB
/** Lo que significa cada filtro «para decidir», debajo de los filtros cuando está puesto */
const EXPLICA: Partial<Record<Filtro, string>> = {
  mapa_sin_stock: 'La tiene otro y no tenemos unidades en ese país. Sin stock Amazon no enseña nuestra oferta: no hay precio que la gane hasta que se reponga.',
  mapa_sin_coste: 'La tiene otro y no sabemos lo que nos cuesta: sin coste no hay suelo y el motor no los toca. Ponlo en la ficha o en Ventas › Productos.',
  mapa_sin_precio: 'La tiene otro, pero la lectura no trae a qué precio se gana (Amazon no da el precio de la oferta destacada). Suele arreglarse en las siguientes lecturas.',
  sin_ofertas: 'La lectura de Amazon no dice de quién es la oferta destacada (no trae ofertas, o trae ofertas sin destacada): suele ser una ficha inactiva o suprimida, sin stock en ese país o con la Buy Box retirada por precio. Míralo en Seller Central.',
  ganables_apagados: 'La tiene otro, se gana bajando a «Para ganar» sin pasar del margen mínimo y el dinámico está apagado. Márcalos («Marcar los … de esta vista») y pulsa «Activar».',
  hueco: 'Son nuestras (no compartidas) y el rival más barato va por encima: «Para ganar» dice hasta dónde se puede subir sin dejar de ser los más baratos (o hasta el FOEP de Amazon), sin pasar del techo. Con «Ganar y subir» en dinámico, el motor ya sube solo.',
  reparto: 'Hoy la Buy Box ha sido nuestra entre el 20 y el 80 % de las lecturas: Amazon la turna. Pequeños cambios de precio mueven mucho, y el motor no baja si el otro va casi igual.',
  amazon: 'Amazon les mueve el precio con su «Automatizar precios» (se mira una vez al día). Con el dinámico de aquí a la vez, se pisarían: el motor no los toca. El botón «Amazon» se lo quita, comprueba que Amazon lo ha quitado y enciende el dinámico. Se puede devolver a Amazon desde la ficha.',
  perdiendo: 'Con stock y un precio de hoy que pierde dinero en cada venta. Revisa el coste o súbelos: el motor, en dinámico, nunca baja del suelo.',
  no_es_precio: 'Sin la Buy Box y ya somos los más baratos: bajar no la traería y el motor no lo hace. Si Amazon no enseña nuestra oferta en ese país (el precio sale del listing), suele estar inactiva o la plantilla de envío no llega allí: míralo en Seller Central. Si nadie la tiene, suele ser el precio de referencia o la ficha. Si la tiene otro más caro, gana por Prime, valoraciones o plazo de entrega: revisa el envío o el estudio «Mándalo a FBA».',
}
/** El hueco de subida se calcula una vez por fila (ordenar lo pide muchas veces) */
const cacheHueco = new WeakMap<FilaBB, Hueco | null>()
const hueco = (f: FilaBB): Hueco | null => {
  if (!cacheHueco.has(f)) cacheHueco.set(f, huecoSubida(f))
  return cacheHueco.get(f) ?? null
}

const POR_PAGINA = 80
const clave = (f: Pick<FilaBB, 'connectionId' | 'mkt' | 'sku'>) => `${f.connectionId}|${f.mkt}|${f.sku}`

const pasa = (f: FilaBB, filtro: Filtro) => (filtro === 'hueco' ? hueco(f) != null : pasaFiltro(f, filtro))

export function PestanaProductos({ filas, cuentas, cliente, alCambiar, inicial }: { filas: FilaBB[]; cuentas: CuentaBB[]; cliente: string; alCambiar: () => void; inicial?: { filtro?: Filtro; texto?: string } | null }) {
  const [filtro, setFiltro] = useState<Filtro>(inicial?.filtro ?? 'todos')
  const [pais, setPais] = useState('todos')
  const [marca, setMarca] = useState('todas')
  const [texto, setTexto] = useState(inicial?.texto ?? '')
  const [ordenar, setOrdenar] = useState<ClaveOrden>(inicial?.filtro === 'hueco' ? 'hueco' : inicial?.filtro === 'ganables_apagados' ? 'margen_ganar' : 'prioridad')
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [abierta, setAbierta] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmar, setConfirmar] = useState<null | { titulo: string; descripcion: string; accion: () => Promise<void>; palabra?: string | null; textoConfirmar?: string }>(null)
  /** Los que se están quitando a Amazon o devolviendo ahora mismo (la petición tarda hasta ~25 s: Amazon lo aplica con retraso) */
  const [enAmazon, setEnAmazon] = useState<Set<string>>(new Set())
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
  // Todo memorizado: con ~10.000 productos, recalcular los 7 contadores en cada clic o tecla se notaba
  const base = useMemo(() => conLocal.filter((f) => (pais === 'todos' || f.mkt === pais) && (marca === 'todas' || (f.marca?.trim() ?? '') === marca)), [conLocal, pais, marca])
  const cuentasFiltro = useMemo(() => {
    const r = Object.fromEntries(TODOS_LOS_FILTROS.map((k) => [k, 0])) as Record<Filtro, number>
    for (const f of base) for (const k of TODOS_LOS_FILTROS) if (pasa(f, k)) r[k]++
    return r
  }, [base])
  // La búsqueda va un paso por detrás de lo que se escribe: el campo responde al instante aunque la lista sea enorme
  const textoDiferido = useDeferredValue(texto)
  const t = textoDiferido.trim().toLowerCase()
  const visibles = useMemo(
    () => base
      .filter((f) => pasa(f, filtro) && (!t || [f.sku, f.asin, f.titulo, f.marca, f.vendedorBuybox].some((x) => x?.toLowerCase().includes(t))))
      .sort(ORDENES[ordenar].cmp),
    [base, filtro, t, ordenar],
  )
  const enPantalla = useMemo(() => visibles.slice(0, pagina * POR_PAGINA), [visibles, pagina])
  const filaAbierta = useMemo(() => (abierta ? conLocal.find((f) => clave(f) === abierta) ?? null : null), [abierta, conLocal])

  /** La vista actual, en CSV (se abre en Excel con las columnas separadas) */
  function exportar() {
    const cab = ['País', 'ASIN', 'SKU', 'Producto', 'Marca', 'Canal', 'Stock', 'Buy Box', 'Vendedor Buy Box', 'Precio Buy Box', 'Nuestro precio', 'Para ganar', 'Margen hoy', 'Margen hoy %', 'Margen si gana', 'Margen si gana %', 'Suelo', 'Techo', 'Coste (€)', 'Estrategia', 'Dinámico', 'Lo último del motor', 'Leído']
    const txt = (x: unknown) => { const v = x == null ? '' : String(x); return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v }
    const n = (x: number | null) => (x == null ? '' : x.toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: false }))
    const lineas = visibles.map((f) => [nombrePais(f.mkt), f.asin, f.sku, f.titulo, f.marca, f.canal, f.stock, f.buybox === 'nuestra' ? 'Nuestra' : f.buybox === 'de_otro' ? 'De otro' : f.buybox === 'nadie' ? 'Nadie' : 'Sin leer', f.vendedorBuybox, n(f.precioBuybox), n(f.precio), n(f.precioGanar), n(f.margenActual), n(f.margenActualPct), n(f.margenGanar), n(f.margenGanarPct), n(f.suelo), n(f.techo), n(f.coste), ESTRATEGIAS[f.estrategia].nombre, f.dinamico ? 'Sí' : 'No', f.error ?? f.motivo, f.leidoAt ? new Date(f.leidoAt).toLocaleString('es-ES') : ''].map(txt).join(';'))
    const blob = new Blob(['\ufeff' + [cab.join(';'), ...lineas].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `buybox-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast.success(`${visibles.length.toLocaleString('es-ES')} productos exportados`)
  }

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

  /**
   * EL PRECIO AUTOMÁTICO DE AMAZON: quitárselo (y pasar al motor) o devolvérselo. Va por cuenta y de 100 en 100. Lo que Amazon no confirma
   * a tiempo queda «Quitando de Amazon…» y lo termina el cron.
   */
  async function regla(lista: FilaBB[], accion: 'quitar' | 'devolver') {
    const claves = lista.map(clave)
    setEnAmazon((s) => new Set([...s, ...claves]))
    const id = toast.loading(accion === 'quitar' ? (lista.length === 1 ? 'Quitándoselo a Amazon y comprobando que lo quita…' : `Quitándoselo a Amazon en ${lista.length} productos…`) : (lista.length === 1 ? 'Devolviéndolo a Amazon…' : `Devolviendo ${lista.length} productos a Amazon…`))
    const res: Array<{ estado: 'hecho' | 'verificando' | 'error'; texto: string }> = []
    try {
      const porCuenta = new Map<string, FilaBB[]>()
      for (const f of lista) porCuenta.set(f.connectionId, [...(porCuenta.get(f.connectionId) ?? []), f])
      for (const [connectionId, fs] of porCuenta) {
        for (let i = 0; i < fs.length; i += 100) {
          const r = await fetch('/api/buybox/regla-amazon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente, connectionId, accion, items: fs.slice(i, i + 100).map((f) => ({ mkt: f.mkt, sku: f.sku })) }) })
          const j = await r.json().catch(() => null)
          if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
          res.push(...(j.resultados ?? []))
        }
      }
      if (res.length === 1) {
        const r = res[0]
        if (r.estado === 'error') toast.error(r.texto, { id, duration: 12_000 })
        else if (r.estado === 'verificando') toast.info(r.texto, { id, duration: 10_000 })
        else toast.success(r.texto, { id, duration: 8_000 })
      } else {
        const n = (e: string) => res.filter((r) => r.estado === e).length
        const error = res.find((r) => r.estado === 'error')
        const partes = [n('hecho') ? `${n('hecho')} hechos` : '', n('verificando') ? `${n('verificando')} esperando a que Amazon lo aplique (se encienden solos)` : '', n('error') ? `${n('error')} sin hacer: ${error?.texto ?? ''}` : ''].filter(Boolean)
        ;(n('error') ? toast.error : toast.success)(partes.join(' · ') || 'Nada que hacer', { id, duration: 12_000 })
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido hacer', { id })
    } finally {
      setEnAmazon((s) => { const n = new Set(s); for (const k of claves) n.delete(k); return n })
      alCambiar()
    }
  }
  const enSimulacion = (lista: FilaBB[]) => lista.some((f) => cuentas.find((c) => c.connectionId === f.connectionId)?.config.modo !== 'activo')
  function pedirQuitar(lista: FilaBB[]) {
    const uno = lista.length === 1 ? lista[0] : null
    setConfirmar({
      titulo: uno ? 'Quitarle el precio automático de Amazon y pasarlo al motor' : `Quitarles el precio automático de Amazon a ${lista.length} productos`,
      descripcion: `${uno ? `Amazon le mueve el precio con «${nombreRegla(uno.reglaAmazon)}».` : 'Amazon les mueve el precio con su «Automatizar precios».'} Se le pide a Amazon que lo quite, se comprueba que de verdad lo ha quitado (de unos segundos a unos minutos) y entonces se enciende el dinámico de aquí, con su suelo y su techo. Hasta que Amazon no lo confirme, el dinámico no se enciende. Se puede devolver a Amazon desde la ficha.${enSimulacion(lista) ? ' Ojo: la cuenta está en simulación, así que mientras no la pases a activo el precio se queda quieto (ya no lo mueve Amazon y el motor solo lo apunta).' : ''}`,
      palabra: null,
      textoConfirmar: 'Sí, quitárselo a Amazon',
      accion: async () => { void regla(lista, 'quitar') },
    })
  }
  function pedirDevolver(lista: FilaBB[]) {
    const uno = lista.length === 1 ? lista[0] : null
    setConfirmar({
      titulo: 'Devolverlo al precio automático de Amazon',
      descripcion: `Se apaga el dinámico de aquí y se vuelve a meter en ${uno?.reglaQuitada ? `«${nombreRegla(uno.reglaQuitada)}»` : 'la regla que tenía'} de Amazon, con el mínimo y el máximo que tenía. Desde ese momento el precio lo vuelve a llevar Amazon.`,
      palabra: null,
      textoConfirmar: 'Sí, devolverlo a Amazon',
      accion: async () => { void regla(lista, 'devolver') },
    })
  }

  const seleccion = useMemo(() => (elegidas.size ? conLocal.filter((f) => elegidas.has(clave(f))) : []), [conLocal, elegidas])
  const deAmazonMarcados = seleccion.filter((f) => f.reglaAmazon && !f.reglaQuitandoDesde && !enAmazon.has(clave(f)))
  const todasMarcadas = enPantalla.length > 0 && enPantalla.every((f) => elegidas.has(clave(f)))
  const cuentaUnica = cuentas.length === 1 ? cuentas[0].connectionId : null

  return (
    <div className="min-w-0 space-y-3">
      {/* ---------------- filtros ---------------- */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="-mx-1 min-w-0 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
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
            ...(cuentasFiltro.revisar > 0 || filtro === 'revisar' ? [{ id: 'revisar' as const, texto: 'Dato raro', cuenta: cuentasFiltro.revisar }] : []),
            ...(cuentasFiltro.amazon > 0 || filtro === 'amazon' ? [{ id: 'amazon' as const, texto: 'Precio de Amazon', cuenta: cuentasFiltro.amazon }] : []),
            // Desde el mapa de «Hoy»: el tramo pulsado, con la misma cuenta que la barra
            ...(FILTROS_MAPA.includes(filtro) ? [{ id: filtro, texto: TEXTO_FILTRO[filtro], cuenta: cuentasFiltro[filtro] }] : []),
          ]}
          valor={filtro}
          onCambio={(v) => { setFiltro(v); setPagina(1) }}
        />
        </div>
        {/* Para decidir (8 dic 2026): los mismos criterios que las tarjetas de la pestaña Decisiones */}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label="Filtros para decidir">
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ls-t4)]">Para decidir</span>
          {FILTROS_DECIDIR.map((k) => {
            const activo = filtro === k
            return (
              <button key={k} type="button" aria-pressed={activo} disabled={!activo && cuentasFiltro[k] === 0}
                onClick={() => { setFiltro(activo ? 'todos' : k); setPagina(1); if (!activo && k === 'hueco') setOrdenar('hueco') }}
                className={cx('inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors disabled:opacity-40',
                  activo ? 'border-[var(--ls-mod-marketing)] bg-[color-mix(in_srgb,var(--ls-mod-marketing)_14%,transparent)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>
                {TEXTO_FILTRO[k]}
                <span className="tabular-nums text-[var(--ls-t4)]">{cuentasFiltro[k].toLocaleString('es-ES')}</span>
              </button>
            )
          })}
        </div>
        {EXPLICA[filtro] && <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">{EXPLICA[filtro]}</p>}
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
          <select value={ordenar} onChange={(e) => { setOrdenar(e.target.value as ClaveOrden); setPagina(1) }} aria-label="Ordenar" title="Cómo se ordena la lista" className="h-9 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 text-[13px] text-[var(--ls-t1)]">
            {(Object.keys(ORDENES) as ClaveOrden[]).map((k) => <option key={k} value={k}>{ORDENES[k].texto}</option>)}
          </select>
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" />
            <input value={texto} onChange={(e) => { setTexto(e.target.value); setPagina(1) }} onKeyDown={(e) => { if (e.key === 'Escape') setTexto('') }} placeholder="SKU, ASIN, nombre, vendedor" aria-label="Buscar" className="h-9 w-[230px] rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-8 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
            {texto && <button type="button" onClick={() => setTexto('')} aria-label="Borrar la búsqueda" className="absolute right-2 grid h-5 w-5 place-items-center rounded-full text-[var(--ls-t4)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]"><X className="h-3.5 w-3.5" /></button>}
          </label>
          <span className="ml-auto flex items-center gap-2">
            <span className="text-[12px] tabular-nums text-[var(--ls-t4)]">{visibles.length.toLocaleString('es-ES')} {visibles.length === 1 ? 'producto' : 'productos'}</span>
            <Boton tamano="sm" variante="secundario" icono={Download} onClick={exportar} disabled={visibles.length === 0} title="Descarga en CSV (Excel) los productos de esta vista, con sus filtros">Exportar</Boton>
          </span>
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
            {deAmazonMarcados.length > 0 && <Boton tamano="sm" variante="secundario" icono={Bot} onClick={() => pedirQuitar(deAmazonMarcados)}>Pasar al motor ({deAmazonMarcados.length} de Amazon)</Boton>}
            <select aria-label="Estrategia de los marcados" defaultValue="" onChange={(e) => { if (e.target.value) void cambiar(seleccion, { estrategia: e.target.value }, 'Estrategia cambiada en {n} productos'); e.target.value = '' }} className="h-8 rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 text-[12.5px] text-[var(--ls-t1)]">
              <option value="">Estrategia…</option>
              {(Object.keys(ESTRATEGIAS) as Estrategia[]).map((k) => <option key={k} value={k}>{ESTRATEGIAS[k].nombre}</option>)}
            </select>
            <button type="button" onClick={() => setElegidas(new Set())} className="ml-1 text-[12px] text-[var(--ls-t4)] hover:text-[var(--ls-t1)]">Quitar selección</button>
          </>
        ) : (
          <span className="text-[12.5px] text-[var(--ls-t4)]">marca productos en la tabla, o</span>
        )}
        {todasMarcadas && visibles.length > enPantalla.length && seleccion.length < visibles.length && (
          <button type="button" onClick={() => setElegidas(new Set(visibles.map(clave)))} className="text-[12px] text-[var(--ls-acc)] hover:underline">
            Marcar los {visibles.length.toLocaleString('es-ES')} de esta vista
          </button>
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
                  <tr key={k} tabIndex={0} onClick={() => setAbierta(k)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setAbierta(k) }} aria-label={`Abrir ${f.titulo ?? f.sku}`} className={cx('cursor-pointer border-b border-[var(--ls-linea)] transition-colors duration-150 last:border-b-0 hover:bg-[var(--ls-sup3)] focus-visible:bg-[var(--ls-sup3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ls-acc)]', elegidas.has(k) && 'bg-[var(--ls-sel)] hover:bg-[var(--ls-sel)]')}>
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
                      {f.buybox === 'de_otro' && <Distancia f={f} />}
                      {f.vendedorBuybox && f.buybox === 'de_otro' && <NombreVendedor id={f.vendedorBuybox} className="mt-0.5 block max-w-[160px] truncate text-[11px] text-[var(--ls-t4)]" />}
                      {f.buybox === 'nuestra' && f.buyboxDesde && <span className="mt-1 block text-[11px] text-[var(--ls-t4)]">desde {hace(f.buyboxDesde).replace('hace ', '')}</span>}
                      {enReparto(f) && <span className="mt-0.5 block text-[11px] text-[var(--ls-e-violeta)]" title="Hoy Amazon la ha turnado: en cuántas lecturas de hoy era nuestra">hoy nuestra {f.diaGanadas} de {f.diaLecturas} ({Math.round((cuotaDia(f) ?? 0) * 100)} %)</span>}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums font-medium text-[var(--ls-t1)]">{dinero(f.precio, f.moneda)}</td>
                    <td className="px-2 py-2 text-right">
                      {f.buybox === 'nuestra' ? (
                        <>
                          <span className="text-[12px] text-[var(--ls-e-verde)]">ya es nuestra</span>
                          <HuecoTexto f={f} />
                        </>
                      ) : (
                        noEsElPrecio(f) ? (
                          <span className="text-[12px] text-[var(--ls-t3)]" title={`No es el precio: ${TEXTO_POR_QUE[porQueNoEsPrecio(f)].largo}`}>no es el precio<span className="block text-[11px] text-[var(--ls-t4)]">{cortoEnLinea(porQueNoEsPrecio(f))}</span></span>
                        ) : (
                          <>
                            <span className="block tabular-nums text-[var(--ls-t1)]" title={f.ganarSegunAmazon ? 'Es el precio que da Amazon (FOEP): a ese precio o menos, la destacada sería la nuestra' : 'Estimado con los precios de los rivales (Amazon no ha dado el FOEP de esta oferta)'}>
                              {dinero(f.precioGanar, f.moneda)}{f.ganarSegunAmazon && <span className="ml-1 align-[1px] text-[10px] font-semibold uppercase tracking-wide text-[var(--ls-e-azul)]">Amazon</span>}
                            </span>
                            <MargenTexto importe={f.margenGanar} pctV={f.margenGanarPct} moneda={f.moneda} className="text-[11.5px]" />
                          </>
                        )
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
                      <CeldaDinamico f={f} ocupado={enAmazon.has(clave(f))} onCambio={(v) => void cambiar([f], { dinamico: v }, v ? 'Dinámico encendido' : 'Dinámico apagado')} onQuitar={() => pedirQuitar([f])} onDevolver={() => pedirDevolver([f])} />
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

      {filaAbierta && <FichaProducto f={filaAbierta} cliente={cliente} cuentas={cuentas} ocupado={enAmazon.has(clave(filaAbierta))} onCerrar={() => setAbierta(null)} onGuardar={(cambios) => cambiar([filaAbierta], cambios, 'Guardado')} onQuitar={() => pedirQuitar([filaAbierta])} onDevolver={() => pedirDevolver([filaAbierta])} />}

      {confirmar && (
        <Confirmacion abierto onCambio={(a) => { if (!a) setConfirmar(null) }} titulo={confirmar.titulo} descripcion={confirmar.descripcion} palabra={confirmar.palabra} textoConfirmar={confirmar.textoConfirmar ?? 'Sí, hacerlo'} tono={confirmar.palabra === null ? 'normal' : undefined} onConfirmar={async () => { await confirmar.accion(); setConfirmar(null) }} />
      )}
    </div>
  )
}

const ORDEN_BB: Record<string, number> = { de_otro: 0, nadie: 1, nuestra: 2, desconocido: 3 }
const orden = (f: FilaBB) => (f.buybox == null ? 4 : ORDEN_BB[f.buybox] ?? 3)
const nulosAlFinal = (a: number | null, b: number | null, desc: boolean) => (a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : desc ? b - a : a - b)
type ClaveOrden = 'prioridad' | 'margen_ganar' | 'margen_hoy' | 'distancia' | 'hueco' | 'stock' | 'precio' | 'leido'
const ORDENES: Record<ClaveOrden, { texto: string; cmp: (a: FilaBB, b: FilaBB) => number }> = {
  prioridad: { texto: 'Orden: lo importante primero', cmp: (a, b) => Number(b.dinamico) - Number(a.dinamico) || orden(a) - orden(b) || (b.margenGanar ?? -999) - (a.margenGanar ?? -999) },
  margen_ganar: { texto: 'Más margen si gana', cmp: (a, b) => nulosAlFinal(a.buybox === 'nuestra' || noEsElPrecio(a) ? null : a.margenGanar, b.buybox === 'nuestra' || noEsElPrecio(b) ? null : b.margenGanar, true) },
  margen_hoy: { texto: 'Menos margen hoy', cmp: (a, b) => nulosAlFinal(a.margenActualPct, b.margenActualPct, false) },
  distancia: { texto: 'Más caros que la Buy Box', cmp: (a, b) => nulosAlFinal(a.buybox === 'de_otro' ? distanciaPct(a) : null, b.buybox === 'de_otro' ? distanciaPct(b) : null, true) },
  hueco: { texto: 'Más margen para subir sin perderla', cmp: (a, b) => nulosAlFinal(hueco(a)?.subidaPct ?? null, hueco(b)?.subidaPct ?? null, true) },
  stock: { texto: 'Más stock', cmp: (a, b) => b.stock - a.stock },
  precio: { texto: 'Precio más alto', cmp: (a, b) => nulosAlFinal(a.precio, b.precio, true) },
  leido: { texto: 'Leídos hace más tiempo', cmp: (a, b) => (a.leidoAt ?? '').localeCompare(b.leidoAt ?? '') },
}

/** Con la Buy Box: hasta dónde se puede subir sin perderla (lib/buybox/decisiones.ts · huecoSubida) */
function HuecoTexto({ f }: { f: FilaBB }) {
  const h = hueco(f)
  if (!h) return null
  const por = h.limite === 'foep' ? 'hasta el FOEP de Amazon' : h.limite === 'techo' ? 'hasta el techo' : 'justo por debajo del rival más barato'
  return (
    <span className="mt-0.5 block text-[11px] tabular-nums" style={{ color: 'var(--ls-e-azul)' }} title={`Se puede subir ${por}${h.yaLoSube ? '. El motor ya lo está subiendo poco a poco' : ''}${h.ganancia != null ? `: ${dinero(h.ganancia, f.moneda)} más de margen por unidad` : ''}`}>
      sube a {dinero(h.hasta, f.moneda)} (+{h.subidaPct.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %){h.yaLoSube ? ' · lo sube el motor' : ''}
    </span>
  )
}

function Distancia({ f }: { f: FilaBB }) {
  const d = distanciaPct(f)
  if (d == null) return null
  const caro = d > 0.05
  // 9 dic 2026: a 45,44 frente a 33,42 + 12,00 (2 céntimos más caros) salía «ya vamos más baratos». Dentro del ±0,05 % es el mismo precio
  const igual = !caro && d >= -0.05
  // Si Amazon (FOEP) dice que se gana más abajo, el precio SÍ es lo que falla aunque puestos en casa vayamos igual o más baratos
  const amazonPideBajar = !caro && f.ganarSegunAmazon && f.precioGanar != null && f.precio != null && f.precioGanar < f.precio
  const texto = caro ? `${d.toLocaleString('es-ES', { maximumFractionDigits: 1 })} % más caros` : igual ? 'al mismo precio' : 'ya vamos más baratos'
  const titulo = caro
    ? 'Cuánto más caros vamos que quien tiene la Buy Box (con su envío)'
    : amazonPideBajar
      ? `Puestos en casa vamos ${igual ? 'al mismo precio' : 'más baratos'}, pero Amazon dice que la destacada sería la nuestra a ${dinero(f.precioGanar, f.moneda)}: el motor baja hasta ahí si el margen lo permite`
      : `Vamos ${igual ? 'al mismo precio' : 'más baratos'} puestos en casa: la Buy Box la decide otra cosa (Prime, valoraciones, plazo de entrega)`
  return (
    <span className="mt-0.5 block text-[11px] tabular-nums" style={{ color: caro || amazonPideBajar ? 'var(--ls-e-ambar)' : 'var(--ls-e-verde)' }} title={titulo}>
      {texto}{amazonPideBajar ? ' · Amazon pide bajar' : ''}
    </span>
  )
}

/**
 * LA CELDA «DINÁMICO». Si Amazon le mueve el precio (su «Automatizar precios»), en vez del interruptor sale el botón «Amazon»: quitárselo y
 * pasarlo al motor. Mientras Amazon lo quita, «Quitando…». Si se le quitó desde aquí y el dinámico está apagado, «Devolver a Amazon».
 */
function CeldaDinamico({ f, ocupado, onCambio, onQuitar, onDevolver }: { f: FilaBB; ocupado: boolean; onCambio: (v: boolean) => void; onQuitar: () => void; onDevolver: () => void }) {
  const ambar = { color: 'var(--ls-e-ambar)', background: 'color-mix(in srgb, var(--ls-e-ambar) 12%, transparent)' }
  if (ocupado || f.reglaQuitandoDesde) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium" style={ambar} title={f.reglaQuitandoDesde ? `Pedido a Amazon el ${new Date(f.reglaQuitandoDesde).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}. En cuanto Amazon lo aplique (suelen ser unos minutos), el dinámico se enciende solo` : 'Hablando con Amazon…'}>
        <Hourglass className="h-3 w-3" />Quitando…
      </span>
    )
  }
  if (f.reglaAmazon) {
    return (
      <span className="inline-flex flex-col items-center gap-1">
        <button type="button" onClick={onQuitar} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold hover:brightness-110" style={ambar} title={`Amazon le mueve el precio con su precio automático («${nombreRegla(f.reglaAmazon)}»). Púlsalo para quitárselo y pasarlo al motor`}>
          <Bot className="h-3 w-3" />Amazon
        </button>
        {f.dinamico && <Interruptor valor etiqueta="Apagar el dinámico" onCambio={onCambio} />}
      </span>
    )
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <span className="inline-flex"><Interruptor valor={f.dinamico} etiqueta={f.dinamico ? 'Apagar el dinámico' : 'Encender el dinámico'} onCambio={onCambio} /></span>
      {!f.dinamico && f.reglaQuitada && (
        <button type="button" onClick={onDevolver} className="text-[10.5px] text-[var(--ls-t4)] hover:text-[var(--ls-acc)] hover:underline" title={`Se le quitó «${nombreRegla(f.reglaQuitada)}» de Amazon para pasarlo al motor`}>Devolver a Amazon</button>
      )}
    </span>
  )
}

function Decision({ f }: { f: FilaBB }) {
  const legible = useTextoMotor()
  const icono = f.decision === 'amazon' ? <Bot className="h-3.5 w-3.5 text-[var(--ls-e-ambar)]" /> : f.decision === 'bajar' ? <ArrowDown className="h-3.5 w-3.5 text-[var(--ls-e-azul)]" /> : f.decision === 'subir' ? <ArrowUp className="h-3.5 w-3.5 text-[var(--ls-e-verde)]" /> : f.decision === 'fallo' ? <AlertTriangle className="h-3.5 w-3.5 text-[var(--ls-e-rojo)]" /> : f.decision === 'revisar' || f.decision === 'frenado' ? <ShieldAlert className="h-3.5 w-3.5 text-[var(--ls-e-ambar)]" /> : f.decision === 'esperando' || f.decision === 'pendiente' ? <Hourglass className="h-3.5 w-3.5 text-[var(--ls-e-ambar)]" /> : <Minus className="h-3.5 w-3.5 text-[var(--ls-t4)]" />
  return (
    <span className="flex min-w-0 items-start gap-1.5" title={legible(f.error ?? f.motivo) || undefined}>
      <span className="mt-[2px] shrink-0">{icono}</span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-[12px] leading-[1.35] text-[var(--ls-t3)]">{legible(f.error ?? f.motivo) || (f.leidoAt ? '—' : 'Pendiente de la primera lectura')}</span>
        {f.dudoso && f.decision !== 'revisar' && <span className="mt-0.5 line-clamp-2 text-[11.5px] leading-[1.35] text-[var(--ls-e-ambar)]" title={f.dudoso}>Dato raro: {f.dudoso}</span>}
        {f.leidoAt && <span className="block text-[10.5px] text-[var(--ls-t4)]">leído {hace(f.leidoAt)}</span>}
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* La ficha de un producto                                              */
/* ------------------------------------------------------------------ */

/** En la ficha: si Amazon le mueve el precio, se dice con qué regla y se ofrece pasarlo al motor; si se le quitó desde aquí, devolvérsela */
function CajaReglaAmazon({ f, ocupado, onQuitar, onDevolver }: { f: FilaBB; ocupado: boolean; onQuitar: () => void; onDevolver: () => void }) {
  const caja = 'flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] leading-[1.45]'
  const fondo = { background: 'color-mix(in srgb, var(--ls-e-ambar) 10%, transparent)' }
  const b2b = f.reglaAmazonB2b ? <span className="basis-full text-[11.5px] text-[var(--ls-t3)]">La oferta para empresas sigue en «{nombreRegla(f.reglaAmazonB2b)}» de Amazon: esa no se puede quitar desde aquí y el motor no la toca.</span> : null
  if (ocupado || f.reglaQuitandoDesde) {
    return (
      <p className={`${caja} text-[var(--ls-e-ambar)]`} style={fondo}>
        <Hourglass className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1">{f.reglaQuitandoDesde ? `Pedido a Amazon el ${new Date(f.reglaQuitandoDesde).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })} que le quite su precio automático. En cuanto lo aplique, el dinámico se enciende solo; si en 45 min no lo ha hecho, sale un aviso en el Registro.` : 'Hablando con Amazon…'}</span>
      </p>
    )
  }
  if (f.reglaAmazon) {
    return (
      <div className={`${caja} text-[var(--ls-e-ambar)]`} style={fondo}>
        <Bot className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1">Amazon le mueve el precio con su precio automático: «{nombreRegla(f.reglaAmazon)}».{f.dinamico ? ' El motor no lo toca para no pisarse.' : ''}</span>
        <Boton tamano="sm" variante="secundario" icono={Zap} onClick={onQuitar}>Quitárselo y pasar al motor</Boton>
        {b2b}
      </div>
    )
  }
  if (f.reglaQuitada) {
    return (
      <div className={`${caja} text-[var(--ls-t3)]`} style={{ background: 'var(--ls-sup2)' }}>
        <Bot className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1">Se le quitó «{nombreRegla(f.reglaQuitada)}» de Amazon para que lo lleve el motor.</span>
        <Boton tamano="sm" variante="fantasma" icono={Undo2} onClick={onDevolver}>Devolver a Amazon</Boton>
        {b2b}
      </div>
    )
  }
  return b2b ? <p className={`${caja} text-[var(--ls-t3)]`} style={{ background: 'var(--ls-sup2)' }}>{b2b}</p> : null
}

function FichaProducto({ f, cliente, cuentas, ocupado, onCerrar, onGuardar, onQuitar, onDevolver }: { f: FilaBB; cliente: string; cuentas: CuentaBB[]; ocupado: boolean; onCerrar: () => void; onGuardar: (c: Record<string, unknown>) => Promise<void>; onQuitar: () => void; onDevolver: () => void }) {
  const legible = useTextoMotor()
  const [suelo, setSuelo] = useState(f.sueloAuto ? '' : String(f.suelo ?? ''))
  const [techo, setTecho] = useState(f.techoAuto ? '' : String(f.techo ?? ''))
  // El suelo de ganancia de este producto: como la cuenta, un % del precio o unos euros por unidad
  const [tipoMin, setTipoMin] = useState<'cuenta' | 'pct' | 'eur'>(f.margenMinEur != null ? 'eur' : f.margenMinPct != null ? 'pct' : 'cuenta')
  const [margen, setMargen] = useState(f.margenMinEur != null ? String(f.margenMinEur) : f.margenMinPct != null ? String(f.margenMinPct) : '')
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
    // Lo que paga el comprador: el precio y, si lo envía el vendedor, el envío de su plantilla (con su IVA y su comisión, como el motor)
    const envioCliente = f.canal !== 'FBA' && (f.calc.envioCobrado ?? 0) > 0 ? (f.calc.envioCobrado as number) : 0
    const total = precio + envioCliente
    const base = total / (1 + iva / 100)
    const factor = f.calc.comisionesConIva ? 1 / (1 + iva / 100) : 1
    const comision = f.feeRefPct * total * factor
    const fba = f.canal === 'FBA' ? (f.feeFba ?? 0) * factor : 0
    // La tasa digital que Amazon suma a la comisión y a la logística (como el motor: lib/buybox/motor.ts)
    const tasa = (comision + fba) * (f.calc.tasaDigital ?? 0)
    const otras = (f.calc.otras ?? 0) * factor
    const envio = f.canal !== 'FBA' ? (f.calc.envioFbm ?? 0) : 0
    const margen = base - c - comision - fba - tasa - otras - envio
    return { precio, envioCliente, iva: total - base, coste: c, comision, fba, tasa, otras, envio, margen, pct: base > 0 ? (margen / base) * 100 : 0 }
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
      // Encenderlo con el precio automático de Amazon puesto haría que se pisaran: se ofrece quitárselo antes
      acciones={<Interruptor valor={f.dinamico} etiqueta="Precio dinámico" onCambio={(v) => (v && f.reglaAmazon ? onQuitar() : void onGuardar({ dinamico: v }))} />}
    >
      <div className="space-y-4 text-[13px]">
        <div className="flex items-start gap-4">
          <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={96} redondeo={12} titulo={f.titulo ?? f.sku} />
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2"><EstadoBuyBox f={f} />{f.dinamico && <Pastilla tono="naranja"><Zap className="h-3 w-3" />Dinámico · {ESTRATEGIAS[f.estrategia].nombre}</Pastilla>}</div>
            <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">{legible(f.motivo) || 'Sin decisión todavía'}</p>
            {f.dudoso && f.decision !== 'revisar' && (
              <p className="flex items-start gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] leading-[1.45] text-[var(--ls-e-ambar)]" style={{ background: 'color-mix(in srgb, var(--ls-e-ambar) 10%, transparent)' }}>
                <ShieldAlert className="mt-[2px] h-3.5 w-3.5 shrink-0" />
                <span>Dato raro: {f.dudoso}. Si lo pones en dinámico, el motor no tocará el precio hasta que esto cuadre.</span>
              </p>
            )}
            <CajaReglaAmazon f={f} ocupado={ocupado} onQuitar={onQuitar} onDevolver={onDevolver} />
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
          <Dato t={f.buybox === 'nuestra' ? 'Hasta dónde subir (FOEP)' : f.ganarSegunAmazon ? 'Para ganar (lo da Amazon)' : 'Para ganar (estimado)'} v={f.buybox === 'nuestra' ? dinero(f.foep, f.moneda) : dinero(f.precioGanar, f.moneda)} />
          {/* El precio de la Buy Box sin el envío del que la tiene: con él se ve por qué «Para ganar» puede quedar por encima (gana el precio puesto en casa) */}
          <Dato t="Buy Box" v={<>{dinero(f.precioBuybox, f.moneda)}{f.envioBuybox ? <span className="ml-1 text-[11.5px] font-normal text-[var(--ls-t3)]">+ {dinero(f.envioBuybox, f.moneda)} envío</span> : null}</>} />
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
                {([['Precio', 'precio', 1], ...((dHoy ?? dGanar)?.envioCliente ? [['Envío que paga el cliente', 'envioCliente', 1]] : []), [`IVA (${iva} %)`, 'iva', -1], ['Coste', 'coste', -1], [`Comisión (${pct((f.feeRefPct ?? 0) * 100, 1)})`, 'comision', -1], ['Tarifa FBA', 'fba', -1], ...(f.calc.tasaDigital ? [[`Tasa digital (${pct(f.calc.tasaDigital * 100, 0)})`, 'tasa', -1]] : []), ['Otras tarifas', 'otras', -1], [f.calc.envioFbm != null ? 'Coste del envío (FBM)' : 'Coste del envío (sin poner)', 'envio', -1]] as Array<[string, keyof NonNullable<typeof dHoy>, number]>).map(([t, k, signo]) => (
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
            <Campo t={`Suelo (${f.moneda})`} valor={suelo} onCambio={setSuelo} placeholder={f.sueloAuto && f.suelo != null ? `auto: ${f.suelo.toFixed(2)}` : 'automático'} ayuda={`Vacío = automático: el precio que deja ${f.gananciaMinima.tipo === 'eur' ? `${f.gananciaMinima.valor} ${f.moneda === 'EUR' ? '€' : f.moneda} por unidad` : `un ${f.gananciaMinima.valor} % de margen`}`} />
            <Campo t={`Techo (${f.moneda})`} valor={techo} onCambio={setTecho} placeholder={f.techoAuto && f.techo != null ? `auto: ${f.techo.toFixed(2)}` : 'automático'} ayuda="Vacío = automático" />
            <label className="block min-w-0">
              <span className="text-[11.5px] text-[var(--ls-t4)]">Ganancia mínima (suelo)</span>
              <span className="mt-1 flex gap-1.5">
                <select value={tipoMin} onChange={(e) => setTipoMin(e.target.value as 'cuenta' | 'pct' | 'eur')} className="h-9 shrink-0 rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-1.5 text-[12.5px] text-[var(--ls-t1)]" aria-label="Tipo de ganancia mínima">
                  <option value="cuenta">Cuenta</option>
                  <option value="pct">%</option>
                  <option value="eur">{f.moneda === 'EUR' ? '€' : f.moneda}</option>
                </select>
                {tipoMin !== 'cuenta' && (
                  <input value={margen} onChange={(e) => setMargen(e.target.value)} inputMode="decimal" placeholder={tipoMin === 'eur' ? 'p. ej. 7' : 'p. ej. 10'} className="h-9 w-full min-w-0 rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 text-[13px] tabular-nums text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]" />
                )}
              </span>
              <span className="mt-1 block text-[11px] leading-[1.35] text-[var(--ls-t4)]">
                {tipoMin === 'cuenta'
                  ? `La de la cuenta: ${cfg?.margenMinEur != null ? `${cfg.margenMinEur} € por unidad` : `${cfg?.margenMinPct ?? 10} % del precio`}`
                  : tipoMin === 'eur'
                    ? 'Lo que deja cada unidad después de coste, comisiones, envío e IVA, sea cual sea el precio'
                    : 'Sobre el precio sin IVA'}
              </span>
            </label>
            <Campo t="Coste por unidad (€)" valor={coste} onCambio={setCoste} placeholder={f.costeOrigen === 'sellerboard' ? `Ventas: ${f.coste?.toFixed(2)}` : f.costeOrigen === 'lote' ? `Último lote: ${f.coste?.toFixed(2)}` : 'sin coste'} ayuda={f.costeOrigen === 'sellerboard' ? 'Vacío = el de Ventas › Productos' : f.costeOrigen === 'lote' ? 'Vacío = el del último lote de Ventas' : 'Ponlo aquí o en Ventas › Productos'} />
          </div>
          <div className="flex justify-end">
            <Boton variante="primario" onClick={() => void onGuardar({
              sueloAuto: suelo.trim() === '', suelo: suelo.trim() === '' ? null : Number(suelo.replace(',', '.')),
              techoAuto: techo.trim() === '', techo: techo.trim() === '' ? null : Number(techo.replace(',', '.')),
              ...(() => {
                const v = tipoMin === 'cuenta' || margen.trim() === '' ? null : Number(margen.replace(',', '.'))
                return { margenMinPct: tipoMin === 'pct' ? v : null, margenMinEur: tipoMin === 'eur' ? v : null }
              })(),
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

'use client'

import { useMemo, useState } from 'react'
import { Box, CheckSquare, Layers, Pencil, RefreshCcw, Search, Square, X } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { EsqueletoTabla } from '@/components/ui-ls/Esqueleto'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { multiploValido, textoDeCajas } from '@/lib/fba/multiplos'
import { medidasValidas, textoDeMedidas, unidadesDeLaCaja, type MedidasDeCaja } from '@/lib/fba/cajas-de-serie'
import type { PlanCliente } from '@/lib/fba/plan-tipos'
import { decimal, entero } from '../formato'
import { leerRespuesta } from '../comun/errores'
import { Producto } from '../comun/Producto'
import type { ClienteRemesas } from '../comun/tipos-ui'
import { invalidarRemesas, useAgencia } from '../comun/useAgencia'
import { usePlan } from '../comun/usePlan'
import { cx } from '../comun/ui'

/**
 * MÚLTIPLOS (Raúl, 22 dic 2026): «a veces se envían cajas de un mismo producto o palés. Las bandanas de Solter se pueden enviar en múltiplos
 * de 100 y los cascos en 15. No podemos enviar ni más ni menos».
 *
 *   · Todo el catálogo: el múltiplo del cliente que lo manda todo igual (Abril Store, cajas de 20) · `fba_reposicion_config.multiplo_caja`.
 *   · Cada producto: el suyo, que manda sobre el de todo el catálogo · `fba_reposicion_sku.unidades_caja` (PUT /api/fba/reposicion-sku).
 *     Si sus envíos van siempre de N en N se sugiere («Sus envíos van de 18 en 18 · Usar»).
 *
 * Lo usan el plan de Reponer (redondea a la caja), la propuesta con IA (lib/fba/reposicion.ts, `multiploDe`) y el campo «Mandar», que lleva
 * lo escrito al múltiplo (lib/fba/multiplos.ts). Lo nuevo entra en Reponer cuando se recalcula el plan: por eso, tras guardar, el botón.
 *
 * CAJA DE SERIE (22 dic 2026, migración 406): las medidas y el peso de la caja llena de cada producto, copiados de su plantilla de embalaje
 * de Seller Central. Con ellas, al pasar un envío a «Encajando» las cajas salen hechas (lib/fba/cajas-de-serie.ts). Las unidades de esa
 * caja son el múltiplo de esta misma fila.
 */

interface Referencia {
  sku: string
  unidadesCaja: number | null
  cajaDeducida: number | null
  cantidadesEnviadas: number[]
}
interface RespuestaSku { referencias: Referencia[]; multiploCliente: number | null; migracion316: boolean; aviso: string | null }
interface RespuestaSerie { medidas: Record<string, MedidasDeCaja>; migracion406: boolean }
interface BorradorCaja { largoCm: string; anchoCm: string; altoCm: string; pesoKg: string }

interface Fila {
  sku: string; asin: string | null; nombre: string | null; variante: string | null
  ritmo: number | null
  suyo: number | null
  sugerido: number | null
  enviadas: number[]
}

type Filtro = 'todos' | 'con' | 'sugeridos'
const POR_PAGINA = 80
const MAXIMO = 500
const SIN_RED = 'No hay conexión con el servidor: comprueba la red y vuelve a probar.'

/** «» o «1» = de una en una (se quita); 2–500 = el múltiplo; lo demás, mal */
function leerMultiplo(t: string): number | null | 'mal' {
  const s = t.trim()
  if (s === '' || s === '1') return null
  const n = Number(s.replace(',', '.'))
  return Number.isInteger(n) && n >= 2 && n <= MAXIMO ? n : 'mal'
}

async function guardarProductos(clienteId: string, filas: Array<{ sku: string; unidadesCaja?: number | null; guardarCajaDeducida?: boolean }>): Promise<string | null> {
  try {
    const res = await fetch(`/api/fba/reposicion-sku?cliente=${encodeURIComponent(clienteId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(filas.length === 1 ? { cliente: clienteId, ...filas[0] } : { cliente: clienteId, filas }),
    })
    const r = await leerRespuesta<unknown>(res, 'No se ha podido guardar el múltiplo')
    return r.ok ? null : r.error
  } catch {
    return SIN_RED
  }
}

async function guardarCajaDeSerie(clienteId: string, sku: string, medidas: MedidasDeCaja | null): Promise<string | null> {
  try {
    const res = await fetch('/api/fba/cajas-serie', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cliente: clienteId, sku, medidas }),
    })
    const r = await leerRespuesta<unknown>(res, 'No se ha podido guardar la caja')
    return r.ok ? null : r.error
  } catch {
    return SIN_RED
  }
}

async function guardarDelCatalogo(clienteId: string, multiplo: number | null): Promise<string | null> {
  try {
    const res = await fetch(`/api/fba/reposicion-config?cliente=${encodeURIComponent(clienteId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clienteId, multiploCaja: multiplo }),
    })
    const r = await leerRespuesta<unknown>(res, 'No se ha podido guardar el múltiplo de todo el catálogo')
    return r.ok ? null : r.error
  } catch {
    return SIN_RED
  }
}

export function VistaMultiplos({ cliente }: { cliente: ClienteRemesas }) {
  const datos = usePlan(cliente.id, { todas: true })
  const refs = useAgencia<RespuestaSku>(`/api/fba/reposicion-sku?cliente=${cliente.id}`, { que: 'No se han podido leer los múltiplos' })
  const serie = useAgencia<RespuestaSerie>(`/api/fba/cajas-serie?cliente=${cliente.id}`, { que: 'No se han podido leer las cajas de serie' })
  const medidas = serie.datos?.medidas ?? {}
  const sin406 = serie.datos?.migracion406 === false
  const plan = datos.plan && datos.deAgencia ? (datos.plan as PlanCliente) : null
  const puedeEditar = cliente.puedeEditar && refs.datos?.migracion316 !== false

  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [escritos, setEscritos] = useState<Record<string, string>>({})
  const [enLote, setEnLote] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [delCatalogo, setDelCatalogo] = useState<string | null>(null)
  const [cambiado, setCambiado] = useState(false)
  // La caja de serie que se está escribiendo (una a la vez)
  const [cajaAbierta, setCajaAbierta] = useState<string | null>(null)
  const [borradorCaja, setBorradorCaja] = useState<BorradorCaja>({ largoCm: '', anchoCm: '', altoCm: '', pesoKg: '' })

  const multiploCliente = refs.datos?.multiploCliente ?? null

  const filas = useMemo<Fila[]>(() => {
    const porSku = new Map((refs.datos?.referencias ?? []).map((r) => [r.sku, r]))
    const vistas = new Set<string>()
    const lista: Fila[] = []
    for (const l of plan?.lineas ?? []) {
      if (vistas.has(l.sku)) continue
      vistas.add(l.sku)
      const r = porSku.get(l.sku)
      const ritmo = l.ritmoPrevisto ?? l.ritmo.previsto ?? l.ritmo.base ?? null
      lista.push({
        sku: l.sku, asin: l.asin, nombre: l.nombre,
        variante: l.modelo && l.talla ? `${l.modelo} · ${l.talla}` : l.talla ?? null,
        ritmo: ritmo !== null && Number.isFinite(ritmo) ? ritmo : null,
        suyo: multiploValido(r?.unidadesCaja ?? null),
        sugerido: multiploValido(r?.cajaDeducida ?? null),
        enviadas: r?.cantidadesEnviadas ?? [],
      })
    }
    // Lo guardado de un producto que ya no está en el plan también se enseña: si no, no se podría quitar
    for (const r of refs.datos?.referencias ?? []) {
      if (vistas.has(r.sku) || multiploValido(r.unidadesCaja) === null) continue
      lista.push({ sku: r.sku, asin: null, nombre: null, variante: null, ritmo: null, suyo: multiploValido(r.unidadesCaja), sugerido: multiploValido(r.cajaDeducida), enviadas: r.cantidadesEnviadas })
    }
    // Orden fijo (lo que más vende primero): al guardar un múltiplo la fila no se mueve de sitio
    return lista.sort((a, b) => (b.ritmo ?? 0) - (a.ritmo ?? 0) || (a.nombre ?? a.sku).localeCompare(b.nombre ?? b.sku, 'es') || a.sku.localeCompare(b.sku))
  }, [plan, refs.datos])

  const esSugerido = (f: Fila) => f.suyo === null && f.sugerido !== null && f.sugerido !== multiploCliente
  const cuentas = { todos: filas.length, con: filas.filter((f) => f.suyo !== null).length, sugeridos: filas.filter(esSugerido).length }
  const q = texto.trim().toLowerCase()
  const filtradas = filas.filter((f) =>
    (filtro === 'todos' || (filtro === 'con' ? f.suyo !== null : esSugerido(f))) &&
    (!q || [f.sku, f.asin, f.nombre, f.variante].some((x) => x?.toLowerCase().includes(q))),
  )
  const visibles = filtradas.slice(0, pagina * POR_PAGINA)
  const todasVisiblesElegidas = visibles.length > 0 && visibles.every((f) => elegidas.has(f.sku))

  const despues = (mensaje: string) => {
    toast.success(mensaje)
    setCambiado(true)
    invalidarRemesas(cliente.id)
    refs.recargar()
  }

  const guardarUno = async (f: Fila, valor: number | null) => {
    if (valor === f.suyo) return
    setGuardando(true)
    const error = await guardarProductos(cliente.id, [{ sku: f.sku, unidadesCaja: valor }])
    setGuardando(false)
    if (error) { toast.error(error); return }
    setEscritos((e) => Object.fromEntries(Object.entries(e).filter(([sku]) => sku !== f.sku)))
    despues(valor ? `${f.nombre ?? f.sku}: se manda de ${valor} en ${valor}.` : `${f.nombre ?? f.sku}: sin múltiplo propio.`)
  }

  const salirDelCampo = (f: Fila) => {
    const t = escritos[f.sku]
    if (t === undefined) return
    const v = leerMultiplo(t)
    if (v === 'mal') { toast.error(`El múltiplo va de 2 a ${MAXIMO} (vacío o 1 = de una en una).`); return }
    void guardarUno(f, v)
  }

  const usarSugerido = async (f: Fila) => {
    setGuardando(true)
    const error = await guardarProductos(cliente.id, [{ sku: f.sku, guardarCajaDeducida: true }])
    setGuardando(false)
    if (error) { toast.error(error); return }
    despues(`${f.nombre ?? f.sku}: se manda de ${f.sugerido} en ${f.sugerido}.`)
  }

  const aplicarEnLote = async (quitar: boolean) => {
    const v = quitar ? null : leerMultiplo(enLote)
    if (v === 'mal' || (!quitar && v === null)) { toast.error(`Escribe un múltiplo de 2 a ${MAXIMO}.`); return }
    const skus = [...elegidas]
    setGuardando(true)
    const error = await guardarProductos(cliente.id, skus.map((sku) => ({ sku, unidadesCaja: v })))
    setGuardando(false)
    if (error) { toast.error(error); return }
    setElegidas(new Set())
    setEnLote('')
    despues(quitar ? `${entero(skus.length)} productos sin múltiplo propio.` : `${entero(skus.length)} productos: se mandan de ${v} en ${v}.`)
  }

  const guardarCatalogo = async () => {
    if (delCatalogo === null) return
    const v = leerMultiplo(delCatalogo)
    if (v === 'mal') { toast.error(`El múltiplo va de 2 a ${MAXIMO} (vacío = cada producto el suyo).`); return }
    if (v === multiploCliente) { setDelCatalogo(null); return }
    setGuardando(true)
    const error = await guardarDelCatalogo(cliente.id, v)
    setGuardando(false)
    if (error) { toast.error(error); return }
    setDelCatalogo(null)
    despues(v ? `Todo el catálogo de ${cliente.nombre}: de ${v} en ${v}, salvo los que tienen el suyo.` : `Todo el catálogo de ${cliente.nombre}: sin múltiplo general.`)
  }

  const abrirCaja = (sku: string) => {
    const m = medidas[sku]
    const t = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','))
    setBorradorCaja({ largoCm: t(m?.largoCm), anchoCm: t(m?.anchoCm), altoCm: t(m?.altoCm), pesoKg: t(m?.pesoKg) })
    setCajaAbierta(sku)
  }

  const guardarCaja = async (f: Fila, quitar: boolean) => {
    const m = quitar ? null : medidasValidas(borradorCaja)
    if (!quitar && !m) { toast.error('Pon largo, ancho y alto en cm y el peso de la caja llena en kg.'); return }
    setGuardando(true)
    const error = await guardarCajaDeSerie(cliente.id, f.sku, m)
    setGuardando(false)
    if (error) { toast.error(error); return }
    setCajaAbierta(null)
    toast.success(m ? `${f.nombre ?? f.sku}: caja de serie de ${textoDeMedidas(m)}.` : `${f.nombre ?? f.sku}: sin caja de serie.`)
    invalidarRemesas(cliente.id)
    serie.recargar()
  }

  const alternar = (sku: string) => setElegidas((s) => { const n = new Set(s); if (n.has(sku)) n.delete(sku); else n.add(sku); return n })
  const alternarVisibles = () => setElegidas((s) => {
    const n = new Set(s)
    if (todasVisiblesElegidas) visibles.forEach((f) => n.delete(f.sku))
    else visibles.forEach((f) => n.add(f.sku))
    return n
  })

  /* ---------------- cargando, error, vacío ---------------- */

  if (!plan || !refs.datos) {
    if (datos.cargando || refs.cargando) return <div role="status" aria-label="Cargando los múltiplos"><EsqueletoTabla filas={8} /></div>
    return (
      <EstadoVacio
        icono={Layers}
        acento="remesas"
        titulo={datos.error || refs.error ? 'No se han podido leer los productos' : 'Todavía no hay plan para este cliente'}
        descripcion={refs.error ?? datos.error ?? 'Los productos salen del plan de reposición: aparecen tras la primera lectura de Amazon.'}
        accion={{ texto: 'Volver a intentar', onClick: () => { datos.recargar(); refs.recargar() } }}
      />
    )
  }

  const campo = 'h-9 w-[84px] rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 text-right text-[13.5px] font-semibold tabular-nums text-[var(--ls-t1)] placeholder:font-normal placeholder:text-[var(--ls-t4)] focus:border-[var(--ls-mod-remesas)] focus:outline-none disabled:opacity-50'

  return (
    <div className="min-w-0 space-y-4 pb-24">
      {/* Qué es */}
      <div className="flex flex-col gap-4 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-5 shadow-[var(--ls-sombra-1)] lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 max-w-[720px]">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--ls-t1)]">Múltiplos de envío</h2>
          <p className="mt-1 text-[13.5px] leading-[1.55] text-[var(--ls-t3)]">
            Productos que solo se pueden mandar de N en N: cajas cerradas del proveedor, palés… El plan de Reponer, la propuesta con IA y el campo
            «Mandar» lo llevan siempre a ese múltiplo: ni más ni menos.
          </p>
          <p className="mt-2 text-[13.5px] leading-[1.55] text-[var(--ls-t3)]">
            Si el producto va siempre en la misma caja (su plantilla de embalaje en Seller Central), pon en «Caja de serie» sus medidas y el peso de la
            caja llena: al pasar un envío a «Encajando», las cajas salen hechas.
          </p>
        </div>
        {/* Todo el catálogo */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-4 py-3">
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[var(--ls-t1)]">Todo el catálogo</p>
            <p className="text-[12px] text-[var(--ls-t4)]">{multiploCliente ? `De ${multiploCliente} en ${multiploCliente}, salvo los que tienen el suyo` : 'Cada producto, el suyo'}</p>
          </div>
          <input
            value={delCatalogo ?? (multiploCliente ? String(multiploCliente) : '')}
            onChange={(e) => setDelCatalogo(e.target.value.replace(/[^\d]/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') void guardarCatalogo() }}
            inputMode="numeric"
            placeholder="—"
            disabled={!puedeEditar || guardando}
            aria-label="Múltiplo de todo el catálogo"
            className={campo}
          />
          {delCatalogo !== null && <Boton tamano="sm" variante="primario" onClick={() => void guardarCatalogo()} cargando={guardando}>Guardar</Boton>}
        </div>
      </div>

      {refs.datos.aviso && <p className="rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3 text-[13px] text-[var(--ls-t2)]">{refs.datos.aviso}</p>}
      {sin406 && <p className="rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3 text-[13px] text-[var(--ls-t2)]">Falta lanzar la migración 406 en Supabase para guardar las cajas de serie.</p>}

      {cambiado && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3 text-[13px] text-[var(--ls-t2)] shadow-[var(--ls-sombra-1)]">
          <span>Los múltiplos nuevos entran en Reponer cuando se recalcula el plan.</span>
          <Boton tamano="sm" icono={RefreshCcw} cargando={datos.recalculando} onClick={async () => { if (await datos.recalcular()) setCambiado(false) }}>Recalcular el plan ahora</Boton>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Segmentado
          etiqueta="Qué productos ver"
          opciones={[
            { id: 'todos' as const, texto: 'Todos', cuenta: cuentas.todos },
            { id: 'con' as const, texto: 'Con múltiplo', cuenta: cuentas.con },
            { id: 'sugeridos' as const, texto: 'Sugeridos por sus envíos', cuenta: cuentas.sugeridos },
          ]}
          valor={filtro}
          onCambio={(v) => { setFiltro(v); setPagina(1) }}
          tamano="sm"
        />
        <label className="ml-auto flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 sm:max-w-[340px]">
          <Search className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" aria-hidden />
          <input value={texto} onChange={(e) => { setTexto(e.target.value); setPagina(1) }} placeholder="Buscar por nombre, ASIN o SKU" aria-label="Buscar producto" className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
          {texto && <button type="button" onClick={() => setTexto('')} aria-label="Borrar la búsqueda" className="text-[var(--ls-t4)] hover:text-[var(--ls-t1)]"><X className="h-4 w-4" /></button>}
        </label>
      </div>

      {elegidas.size > 0 && puedeEditar && (
        <div className="sticky top-2 z-[2] flex flex-wrap items-center gap-3 rounded-[12px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-4 py-2.5 shadow-[var(--ls-sombra-2)]">
          <span className="text-[13px] font-medium text-[var(--ls-t1)]">{entero(elegidas.size)} marcado{elegidas.size === 1 ? '' : 's'}</span>
          <span className="text-[13px] text-[var(--ls-t3)]">De</span>
          <input value={enLote} onChange={(e) => setEnLote(e.target.value.replace(/[^\d]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') void aplicarEnLote(false) }} inputMode="numeric" placeholder="15" aria-label="Múltiplo para los marcados" className={campo} />
          <span className="text-[13px] text-[var(--ls-t3)]">en {enLote || 'N'}</span>
          <Boton tamano="sm" variante="primario" onClick={() => void aplicarEnLote(false)} cargando={guardando}>Poner</Boton>
          <Boton tamano="sm" variante="fantasma" onClick={() => void aplicarEnLote(true)} disabled={guardando}>Quitar el múltiplo</Boton>
          <Boton tamano="sm" variante="fantasma" className="ml-auto" onClick={() => setElegidas(new Set())}>Desmarcar</Boton>
        </div>
      )}

      {visibles.length === 0 ? (
        <EstadoVacio compacto icono={Layers} acento="remesas" titulo={filtro === 'con' && !q ? 'Ningún producto tiene múltiplo propio' : 'Ningún producto con ese filtro'}
          descripcion={filtro === 'con' && !q ? 'Escríbelo en la columna «Múltiplo» de «Todos», o marca varios y ponlo de una vez.' : undefined}
          accion={filtro !== 'todos' ? { texto: 'Ver todos', onClick: () => setFiltro('todos') } : undefined} />
      ) : (
        <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
          <div className="hidden grid-cols-[40px_minmax(0,1fr)_90px_110px_200px_minmax(0,260px)] items-center gap-3 border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-3 text-[11.5px] font-medium text-[var(--ls-t4)] md:grid">
            <button type="button" onClick={alternarVisibles} aria-label={todasVisiblesElegidas ? 'Quitar los de la página' : 'Marcar los de la página'} className="grid place-items-center text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
              {todasVisiblesElegidas ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-remesas)]" /> : <Square className="h-4 w-4" />}
            </button>
            <span>Producto</span>
            <span className="text-right" title="Unidades al día previstas">Ventas/día</span>
            <span className="text-right">Múltiplo</span>
            <span>Caja de serie</span>
            <span>De dónde sale</span>
          </div>
          <ul>
            {visibles.map((f) => {
              const elegida = elegidas.has(f.sku)
              const escrito = escritos[f.sku]
              const vale = f.suyo ?? multiploCliente
              const caja = medidas[f.sku] ?? null
              const abierta = cajaAbierta === f.sku
              return (
                <li key={f.sku} className={cx('grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border-b border-[var(--ls-linea)] px-3 py-2.5 last:border-b-0 md:grid-cols-[40px_minmax(0,1fr)_90px_110px_200px_minmax(0,260px)]', elegida && 'bg-[var(--ls-sup2)]')}>
                  <button type="button" onClick={() => alternar(f.sku)} aria-label={elegida ? 'Desmarcar' : 'Marcar'} aria-pressed={elegida} className="grid place-items-center text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
                    {elegida ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-remesas)]" /> : <Square className="h-4 w-4" />}
                  </button>
                  <Producto asin={f.asin} sku={f.sku} nombre={f.nombre ?? f.sku} variante={f.variante} lado={36} />
                  <span className="col-start-2 text-[12.5px] tabular-nums text-[var(--ls-t3)] md:col-start-auto md:text-right md:text-[13px] md:text-[var(--ls-t2)]">
                    <span className="md:hidden">Vende </span>{f.ritmo !== null ? `${decimal(f.ritmo)}` : '—'}<span className="md:hidden"> ud/día</span>
                  </span>
                  <span className="col-start-2 flex md:col-start-auto md:justify-end">
                    <input
                      value={escrito ?? (f.suyo ? String(f.suyo) : '')}
                      onChange={(e) => setEscritos((x) => ({ ...x, [f.sku]: e.target.value.replace(/[^\d]/g, '') }))}
                      onBlur={() => salirDelCampo(f)}
                      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                      inputMode="numeric"
                      placeholder={multiploCliente ? String(multiploCliente) : '—'}
                      disabled={!puedeEditar}
                      aria-label={`Múltiplo de ${f.nombre ?? f.sku}`}
                      className={campo}
                    />
                  </span>
                  <span className="col-start-2 min-w-0 md:col-start-auto">
                    {caja ? (
                      <button type="button" onClick={() => puedeEditar && !sin406 && abrirCaja(f.sku)} disabled={!puedeEditar || sin406} className="group flex min-w-0 items-start gap-1.5 text-left disabled:cursor-default" title={puedeEditar ? 'Cambiar la caja de serie' : undefined}>
                        <Box className="mt-[2px] h-[14px] w-[14px] shrink-0 text-[var(--ls-t3)]" aria-hidden />
                        <span className="min-w-0 text-[12.5px] leading-[1.4]">
                          <span className="block tabular-nums text-[var(--ls-t1)]">{textoDeMedidas(caja)}</span>
                          <span className="block text-[11.5px] text-[var(--ls-t4)]">{unidadesDeLaCaja(f.suyo, multiploCliente)} ud por caja</span>
                        </span>
                        {puedeEditar && !sin406 && <Pencil className="mt-[3px] h-3 w-3 shrink-0 text-[var(--ls-t4)] opacity-0 group-hover:opacity-100" aria-hidden />}
                      </button>
                    ) : puedeEditar && !sin406 ? (
                      <button type="button" onClick={() => abrirCaja(f.sku)} className="text-[12.5px] font-medium text-[var(--ls-acc)] hover:underline">Poner caja</button>
                    ) : (
                      <span className="text-[12.5px] text-[var(--ls-t4)]">—</span>
                    )}
                  </span>
                  <span className="col-start-2 min-w-0 text-[12.5px] leading-[1.45] text-[var(--ls-t3)] md:col-start-auto">
                    {f.suyo !== null ? (
                      <><span className="font-medium text-[var(--ls-t1)]">De {f.suyo} en {f.suyo}</span> · puesto a mano</>
                    ) : multiploCliente ? (
                      <>De {multiploCliente} en {multiploCliente} · el de todo el catálogo</>
                    ) : (
                      <>De una en una</>
                    )}
                    {esSugerido(f) && (
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span title={f.enviadas.length ? `Mandado: ${f.enviadas.map((n) => entero(n)).join(', ')}` : undefined}>Sus envíos van de {f.sugerido} en {f.sugerido}</span>
                        {puedeEditar && <button type="button" onClick={() => void usarSugerido(f)} disabled={guardando} className="font-medium text-[var(--ls-acc)] hover:underline disabled:opacity-50">Usar</button>}
                      </span>
                    )}
                    {vale && f.ritmo ? <span className="mt-0.5 block text-[11.5px] text-[var(--ls-t4)]">Un mes de ventas ≈ {textoDeCajas(Math.max(vale, Math.round((f.ritmo * 30) / vale) * vale), vale)}</span> : null}
                  </span>
                  {abierta && (
                    <div className="col-span-full flex flex-wrap items-end gap-2 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-3 md:ml-[52px]">
                      {([
                        ['largoCm', 'Largo', 'cm'],
                        ['anchoCm', 'Ancho', 'cm'],
                        ['altoCm', 'Alto', 'cm'],
                        ['pesoKg', 'Peso de la caja llena', 'kg'],
                      ] as const).map(([clave, texto, unidad]) => (
                        <label key={clave} className="flex flex-col gap-1 text-[11.5px] text-[var(--ls-t3)]">
                          {texto}
                          <span className="flex items-center gap-1">
                            <input
                              value={borradorCaja[clave]}
                              onChange={(e) => setBorradorCaja((b) => ({ ...b, [clave]: e.target.value.replace(/[^\d.,]/g, '') }))}
                              onKeyDown={(e) => { if (e.key === 'Enter') void guardarCaja(f, false); if (e.key === 'Escape') setCajaAbierta(null) }}
                              inputMode="decimal"
                              autoFocus={clave === 'largoCm'}
                              aria-label={`${texto} de la caja de ${f.nombre ?? f.sku} (${unidad})`}
                              className={campo}
                            />
                            <span className="text-[12px] text-[var(--ls-t4)]">{unidad}</span>
                          </span>
                        </label>
                      ))}
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        {caja && <Boton tamano="sm" variante="fantasma" onClick={() => void guardarCaja(f, true)} disabled={guardando}>Quitar la caja</Boton>}
                        <Boton tamano="sm" variante="fantasma" onClick={() => setCajaAbierta(null)} disabled={guardando}>Cancelar</Boton>
                        <Boton tamano="sm" variante="primario" onClick={() => void guardarCaja(f, false)} cargando={guardando}>Guardar</Boton>
                      </div>
                      <p className="basis-full text-[11.5px] text-[var(--ls-t4)]">
                        Cópialas de su plantilla de embalaje en Seller Central. Cada caja lleva {unidadesDeLaCaja(f.suyo, multiploCliente)} ud: el múltiplo de este producto.
                      </p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {filtradas.length > visibles.length && (
            <div className="border-t border-[var(--ls-linea)] p-3 text-center">
              <Boton tamano="sm" variante="fantasma" onClick={() => setPagina((p) => p + 1)}>Ver {entero(Math.min(POR_PAGINA, filtradas.length - visibles.length))} más de {entero(filtradas.length - visibles.length)}</Boton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

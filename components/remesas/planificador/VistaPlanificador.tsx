'use client'

import { useMemo, useState } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowRight, Boxes, CheckSquare, ClipboardPlus, Hourglass, PackageCheck, Search, Sparkles, Square, Truck, Wand2, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { EsqueletoTabla, EsqueletoTarjeta } from '@/components/ui-ls/Esqueleto'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import {
  FILTROS_PLANIFICADOR, buscarEnFila, filaDe, ordenarFilas, pasaFiltroPlanificador, resumenPlanificador, tonoDeDias,
  type BloquePlanificador, type FilaPlanificador, type FiltroPlanificador, type TramoPlanificador,
} from '@/lib/fba/planificador-vista'
import { alMultiplo, esMultiplo, multiploValido, textoDeCajas } from '@/lib/fba/multiplos'
import type { PlanCliente } from '@/lib/fba/plan-tipos'
import { decimal, dinero, entero, fechaCorta } from '../formato'
import { BandaDeCalidad } from '../comun/BandaDeCalidad'
import { leerRespuesta } from '../comun/errores'
import { Producto } from '../comun/Producto'
import type { CallbacksRemesas, ClienteRemesas, SesionRemesas } from '../comun/tipos-ui'
import { invalidarRemesas, useAgencia } from '../comun/useAgencia'
import { usePlan } from '../comun/usePlan'
import { cx } from '../comun/ui'

/**
 * EL PLANIFICADOR DE UN CLIENTE (`?vista=cliente&seccion=planificador`): la pantalla de entrada de la agencia en cada cliente.
 *
 * Responde a «¿qué hay que mandar a Amazon, cuándo y cuánto dinero hace falta?», como el planificador de Sellerboard:
 *   1. La banda de calidad (si los datos van atrasados, nada de lo de abajo es fiable).
 *   2. Cinco tarjetas en euros: Hay que mandar (unidades, dinero necesario, ventas en riesgo) · En Amazon · De camino · En preparación · Propuesto.
 *   3. Una tabla con TODO el catálogo: foto, nombre, ASIN y SKU, estado, stock, ventas al día, días que quedan, de camino, en preparación,
 *      cuándo decidir, cuánto mandar (editable), coste, valor del inventario y dinero necesario.
 *   4. Se marcan filas y «Crear propuesta» crea el borrador con esas cantidades (POST /api/fba/remesas) y lo abre en Propuestas.
 *
 * Las cifras son las del plan de reposición (el mismo que «Reponer», las alertas y la IA): aquí solo se ordenan y se ponen en euros con
 * el coste de cada referencia (/api/fba/costes). Solo agencia.
 */

const POR_PAGINA = 60

/**
 * El múltiplo que obliga en el campo «Mandar»: el que ha puesto una persona (pestaña «Múltiplos», del producto o de todo el catálogo).
 * La caja deducida de sus envíos es una suposición: el plan redondea a ella, pero a mano se puede mandar otra cosa.
 */
const multiploObligado = (f: Pick<FilaPlanificador, 'multiplo' | 'multiploOrigen'>): number | null =>
  f.multiploOrigen === 'sku' || f.multiploOrigen === 'cliente' ? f.multiplo : null

const TRAMO: Record<TramoPlanificador, { texto: string; tono: TonoEstado }> = {
  ya: { texto: 'Urgente', tono: 'rojo' },
  pronto: { texto: 'Pronto', tono: 'ambar' },
  no: { texto: 'Bien', tono: 'verde' },
  aparte: { texto: 'Parado', tono: 'gris' },
}

export function VistaPlanificador({
  sesion,
  cliente,
  callbacks,
  onLeerAmazon,
  leyendo = false,
}: {
  sesion: SesionRemesas
  cliente: ClienteRemesas
  callbacks: CallbacksRemesas
  onLeerAmazon?: () => void
  leyendo?: boolean
}) {
  const datos = usePlan(cliente.id, { todas: true })
  const costes = useAgencia<{ costes: Record<string, number> }>(`/api/fba/costes?cliente=${cliente.id}`, { que: 'No se han podido leer los costes' })
  const plan = datos.plan && datos.deAgencia ? (datos.plan as PlanCliente) : null
  const moneda = plan?.moneda ?? cliente.moneda
  const hoy = plan?.hoy ?? new Date().toISOString().slice(0, 10)

  const [filtro, setFiltro] = useState<FiltroPlanificador>('actuar')
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [cantidades, setCantidades] = useState<Record<string, number>>({})
  const [creando, setCreando] = useState(false)
  const [revisando, setRevisando] = useState(false)

  const filas = useMemo(() => {
    if (!plan) return [] as FilaPlanificador[]
    const c = costes.datos?.costes ?? {}
    return ordenarFilas(plan.lineas.map((l) => filaDe(l, c[l.sku] ?? null, plan.hoy)))
  }, [plan, costes.datos])
  const resumen = useMemo(() => resumenPlanificador(filas), [filas])
  const cuentas = useMemo(() => {
    const r = {} as Record<FiltroPlanificador, number>
    for (const f of FILTROS_PLANIFICADOR) r[f.id] = filas.filter((x) => pasaFiltroPlanificador(x, f.id)).length
    return r
  }, [filas])
  const visibles = useMemo(() => filas.filter((f) => pasaFiltroPlanificador(f, filtro) && buscarEnFila(f, texto)), [filas, filtro, texto])
  const enPantalla = visibles.slice(0, pagina * POR_PAGINA)

  // Lo escrito a mano se lleva a su múltiplo (CampoCantidad ya lo hace al salir del campo; esto es por si se crea sin salir)
  const cantidadDe = (f: FilaPlanificador) => alMultiplo(cantidades[f.sku] ?? f.cantidad, multiploObligado(f))
  const seleccion = filas.filter((f) => elegidas.has(f.sku) && cantidadDe(f) > 0)
  const totalSel = seleccion.reduce(
    (a, f) => {
      const u = cantidadDe(f)
      return { unidades: a.unidades + u, dinero: a.dinero + (f.coste != null ? u * f.coste : 0), sinCoste: a.sinCoste + (f.coste == null ? 1 : 0) }
    },
    { unidades: 0, dinero: 0, sinCoste: 0 },
  )

  const alternar = (sku: string) =>
    setElegidas((s) => {
      const n = new Set(s)
      if (n.has(sku)) n.delete(sku)
      else n.add(sku)
      return n
    })
  const elegirLoQueHayQueMandar = () => setElegidas(new Set(filas.filter((f) => pasaFiltroPlanificador(f, 'actuar')).map((f) => f.sku)))
  const todasVisiblesElegidas = enPantalla.length > 0 && enPantalla.every((f) => elegidas.has(f.sku))
  const alternarVisibles = () =>
    setElegidas((s) => {
      const n = new Set(s)
      if (todasVisiblesElegidas) enPantalla.forEach((f) => n.delete(f.sku))
      else enPantalla.forEach((f) => n.add(f.sku))
      return n
    })

  async function crearPropuesta() {
    if (seleccion.length === 0 || !plan) return
    setCreando(true)
    try {
      const salida = seleccion.map((f) => f.salirAntesDe).filter((x): x is string => !!x).sort()[0]
      const fechaEnvio = salida && salida > hoy ? salida : hoy
      const lineasPlan = new Map(plan.lineas.map((l) => [l.sku, l]))
      const res = await fetch('/api/fba/remesas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: cliente.id,
          marketplaceId: cliente.mercadoRemesa,
          nombre: `Reposición ${fechaCorta(hoy)}`,
          fechaEnvio,
          referenciaEnvio: null,
          lineas: seleccion.map((f) => {
            const l = lineasPlan.get(f.sku)
            return { sku: f.sku, unidades: cantidadDe(f), nombre: f.nombre, variante: l?.talla ?? null, fnsku: f.fnsku, asin: f.asin, referencia: l?.modelo ?? null }
          }),
        }),
      })
      const r = await leerRespuesta<{ id: string }>(res, 'No se ha podido crear la propuesta')
      if (!r.ok) {
        toast.error(r.error)
        return
      }
      toast.success(`Propuesta creada: ${seleccion.length} referencias, ${entero(totalSel.unidades)} unidades`)
      invalidarRemesas(cliente.id)
      setElegidas(new Set())
      callbacks.onIrA('cliente', 'propuestas', { cliente: cliente.id, remesa: r.datos.id })
    } catch {
      toast.error('Se ha cortado la conexión con el servidor: no se ha creado nada.')
    } finally {
      setCreando(false)
    }
  }

  async function revisarConIa() {
    setRevisando(true)
    try {
      const res = await fetch('/api/fba/plan/ia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clienteId: cliente.id }) })
      const r = await leerRespuesta<{ revision: { aviso?: string | null } }>(res, 'No se ha podido revisar el plan con la IA')
      if (!r.ok) {
        if (r.estado === 429) toast.message(r.error)
        else toast.error(r.error)
        return
      }
      if (r.datos.revision.aviso) toast.warning(r.datos.revision.aviso)
      else toast.success('La IA ha revisado el plan: verás sus ajustes con ✦ en cada referencia')
      invalidarRemesas(cliente.id)
      datos.recargar()
    } catch {
      toast.error('No hay conexión con el servidor.')
    } finally {
      setRevisando(false)
    }
  }

  /* ---------------- cargando, error, vacío ---------------- */

  if (!plan) {
    if (datos.cargando) {
      return (
        <div className="space-y-4" role="status" aria-label="Cargando el planificador">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <EsqueletoTarjeta key={i} />)}</div>
          <EsqueletoTabla filas={8} />
        </div>
      )
    }
    return (
      <EstadoVacio
        icono={Boxes}
        acento="remesas"
        titulo={datos.error ? 'No se ha podido leer el plan' : 'Todavía no hay plan para este cliente'}
        descripcion={datos.error ?? 'El plan sale del stock y las ventas de Amazon. Si el cliente acaba de conectarse, aparece tras la primera lectura.'}
        accion={{ texto: 'Volver a intentar', onClick: () => datos.recargar() }}
      />
    )
  }

  const sinCosteTotal = filas.filter((f) => f.coste == null && (f.enAmazon > 0 || f.cantidad > 0)).length

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-w-0 space-y-4 pb-24">
        <BandaDeCalidad
          calidad={plan.calidad}
          esAdmin={sesion.esAdmin}
          puedeEditar={cliente.puedeEditar}
          hoy={hoy}
          onLeerAmazon={sesion.esAdmin ? onLeerAmazon : undefined}
          leyendo={leyendo}
          onPonerPlazos={cliente.puedeEditar ? () => callbacks.onIrA('cliente', 'ficha', { cliente: cliente.id }) : undefined}
        />

        {/* ---------------- cabecera ---------------- */}
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">Qué mandar a Amazon y cuándo</h2>
            <p className="mt-1 max-w-[760px] text-[13px] leading-[1.5] text-[var(--ls-t3)]">
              Cuenta lo que hay en Amazon, lo que va de camino y lo que ya está en preparación, y propone cuánto mandar de cada producto.
              {datos.pasada?.calculadoAt && <> Calculado {haceCuanto(datos.pasada.calculadoAt)}.</>}
            </p>
          </div>
          <div className="ls-sin-barra -mx-4 flex min-w-0 items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <Boton icono={Sparkles} onClick={revisarConIa} cargando={revisando} title="La IA revisa el plan (temporada, tallas, tendencias) y ajusta lo que vea raro. Dos veces al día.">
              Revisar con IA
            </Boton>
            {cliente.puedeEditar && (
              <Boton icono={Wand2} onClick={() => callbacks.onPropuestaAMedida(cliente.id)} title="La IA prepara una propuesta completa con tus condiciones (tope de unidades, notas…)">
                Propuesta con IA
              </Boton>
            )}
            <Boton variante="fantasma" iconoDerecha={ArrowRight} onClick={() => callbacks.onIrA('cliente', 'reposicion', { cliente: cliente.id })}>
              Detalle del plan
            </Boton>
          </div>
        </div>

        {/* ---------------- tarjetas ---------------- */}
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <TarjetaActuar r={resumen.actuar} moneda={moneda} hoy={hoy} activa={filtro === 'actuar'} onClick={() => { setFiltro('actuar'); setPagina(1) }} />
          {/* En el móvil, las cuatro de contexto se deslizan de lado (no empujan la tabla tres pantallas abajo); desde sm, rejilla */}
          <div className="ls-sin-barra -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:contents">
            <TarjetaBloque i={1} titulo="En Amazon" icono={PackageCheck} color="var(--ls-mod-remesas)" b={resumen.enAmazon} moneda={moneda} pista="Vendible y reservado ahora mismo" />
            <TarjetaBloque i={2} titulo="De camino" icono={Truck} color={COLOR_ESTADO.azul} b={resumen.deCamino} moneda={moneda} pista="Enviado, aún sin poder venderse" />
            <TarjetaBloque i={3} titulo="En preparación" icono={Hourglass} color={COLOR_ESTADO.violeta} b={resumen.enPreparacion} moneda={moneda} pista="En propuestas que aún no han salido" />
            <TarjetaBloque i={4} titulo="Lo que propone el plan" icono={ClipboardPlus} color={COLOR_ESTADO.naranja} b={resumen.propuesto} moneda={moneda} pista="Todo, también lo que puede esperar más de un mes" />
          </div>
        </div>
        {sinCosteTotal > 0 && (
          <p className="text-[12px] text-[var(--ls-t4)]">
            {entero(sinCosteTotal)} producto{sinCosteTotal === 1 ? '' : 's'} sin coste: no suman en el dinero. El coste se pone en Contabilidad → Costes de producto o en el tablero de Ventas.
          </p>
        )}

        {/* ---------------- filtros ---------------- */}
        <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <Segmentado
            etiqueta="Qué productos ver"
            opciones={FILTROS_PLANIFICADOR.map((f) => ({ id: f.id, texto: f.texto, cuenta: cuentas[f.id] }))}
            valor={filtro}
            onCambio={(v) => { setFiltro(v); setPagina(1) }}
            tamano="sm"
          />
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          {cliente.puedeEditar && resumen.actuar.referencias > 0 && (
            <Boton icono={CheckSquare} onClick={elegirLoQueHayQueMandar} className="shrink-0">
              Marcar lo que hay que mandar ({resumen.actuar.referencias})
            </Boton>
          )}
          <label className="relative flex min-w-0 items-center lg:w-[300px]">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" aria-hidden />
            <input
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setPagina(1) }}
              placeholder="Buscar por nombre, ASIN o SKU"
              aria-label="Buscar producto"
              className="h-10 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-9 pr-8 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)] focus:border-[var(--ls-mod-remesas)] focus:outline-none"
            />
            {texto && (
              <button type="button" onClick={() => setTexto('')} aria-label="Borrar búsqueda" className="absolute right-2 rounded p-1 text-[var(--ls-t4)] hover:text-[var(--ls-t1)]">
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          </div>
        </div>

        {/* ---------------- tabla ---------------- */}
        {visibles.length === 0 ? (
          <EstadoVacio
            compacto
            icono={PackageCheck}
            acento="remesas"
            titulo={filtro === 'actuar' && !texto ? 'No hay que mandar nada ahora' : 'Ningún producto con ese filtro'}
            descripcion={filtro === 'actuar' && !texto ? 'Todo lo que vende tiene stock suficiente para el plazo. Mira «Todo el catálogo» para ver cada producto.' : undefined}
            accion={filtro !== 'todo' ? { texto: 'Ver todo el catálogo', onClick: () => setFiltro('todo') } : undefined}
          />
        ) : (
          <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
            {/* Escritorio */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1180px] border-collapse text-[13px]">
                <thead className="sticky top-0 z-[1] bg-[var(--ls-sup2)] text-[11.5px] font-medium text-[var(--ls-t4)]">
                  <tr className="border-b border-[var(--ls-linea)]">
                    <th className="w-10 px-3 py-3 text-left">
                      <button type="button" onClick={alternarVisibles} aria-label={todasVisiblesElegidas ? 'Quitar los de la página' : 'Marcar los de la página'} className="grid place-items-center text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
                        {todasVisiblesElegidas ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-remesas)]" /> : <Square className="h-4 w-4" />}
                      </button>
                    </th>
                    <th className="px-2 py-3 text-left">Producto</th>
                    <Th>Estado</Th>
                    <Th derecha titulo="Vendible en Amazon (y reservado debajo)">En Amazon</Th>
                    <Th derecha titulo="Unidades al día previstas">Ventas/día</Th>
                    <Th derecha titulo="Días que aguanta lo que hay en Amazon">Le quedan</Th>
                    <Th derecha titulo="Enviado a Amazon, aún sin poder venderse">De camino</Th>
                    <Th derecha titulo="En propuestas que aún no han salido">En prep.</Th>
                    <Th derecha titulo="Cuándo hay que decidir el envío para llegar a tiempo">Decidir</Th>
                    <Th derecha titulo="Cuánto mandar (puedes cambiarlo)">Mandar</Th>
                    <Th derecha titulo="Coste por unidad">Coste</Th>
                    <Th derecha titulo="Lo que hay en Amazon, a coste">Valor stock</Th>
                    <Th derecha titulo="Cantidad a mandar × coste">Dinero</Th>
                  </tr>
                </thead>
                <tbody>
                  {enPantalla.map((f) => (
                    <tr
                      key={f.sku}
                      onClick={() => alternar(f.sku)}
                      className={cx('cursor-pointer border-b border-[var(--ls-linea)] transition-colors last:border-b-0 hover:bg-[var(--ls-sup3)]', elegidas.has(f.sku) && 'bg-[var(--ls-sel)] hover:bg-[var(--ls-sel)]')}
                    >
                      <td className="px-3 py-3 align-middle">
                        {elegidas.has(f.sku) ? <CheckSquare className="h-4 w-4 text-[var(--ls-mod-remesas)]" /> : <Square className="h-4 w-4 text-[var(--ls-t4)]" />}
                      </td>
                      <td className="max-w-[420px] px-2 py-[10px]">
                        <Producto
                          asin={f.asin}
                          sku={f.sku}
                          nombre={f.nombre}
                          variante={f.variante}
                          lado={44}
                          extra={<Porque f={f} />}
                        />
                      </td>
                      <td className="px-2 py-2"><Pastilla tono={TRAMO[f.tramo].tono}>{TRAMO[f.tramo].texto}</Pastilla></td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        <span className="block font-medium text-[var(--ls-t1)]">{entero(f.enAmazon)}</span>
                        {f.reservadas > 0 && <span className="block text-[11px] text-[var(--ls-t4)]">+{entero(f.reservadas)} res.</span>}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t2)]">{f.ritmo != null ? decimal(f.ritmo, f.ritmo < 10 ? 1 : 0) : '—'}</td>
                      <td className="px-2 py-2 text-right" title={`Un envío tarda ${plan.plazo.hastaLaVenta} días en estar a la venta`}><DiasPastilla dias={f.diasQueQuedan} agotado={f.enAmazon <= 0 && f.tramo !== 'aparte'} plazo={plan.plazo} sufijo=" d" /></td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t2)]">{f.deCamino > 0 ? entero(f.deCamino) : <Nada />}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t2)]">{f.enPreparacion > 0 ? entero(f.enPreparacion) : <Nada />}</td>
                      <td className="px-2 py-2 text-right"><Decidir dias={f.diasParaDecidir} /></td>
                      <td className="px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                        <CampoCantidad
                          valor={cantidadDe(f)}
                          propuesta={f.cantidad}
                          cajas={f.cajas}
                          multiplo={multiploObligado(f)}
                          onCambio={(n) => {
                            setCantidades((c) => ({ ...c, [f.sku]: n }))
                            if (n > 0) setElegidas((s) => new Set(s).add(f.sku))
                          }}
                        />
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t3)]">{f.coste != null ? dinero(f.coste, moneda, 2) : <Nada />}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t2)]">{f.valorInventario ? dinero(f.valorInventario, moneda) : <Nada />}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium text-[var(--ls-t1)]">
                        {f.coste != null && cantidadDe(f) > 0 ? dinero(cantidadDe(f) * f.coste, moneda) : <Nada />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Móvil: una tarjeta por producto */}
            <ul className="divide-y divide-[var(--ls-linea)] lg:hidden">
              {enPantalla.map((f) => (
                <li key={f.sku} className={cx('flex flex-col gap-3 p-4', elegidas.has(f.sku) && 'bg-[var(--ls-sel)]')}>
                  <div className="flex items-start gap-3">
                    <button type="button" onClick={() => alternar(f.sku)} aria-label={elegidas.has(f.sku) ? 'Quitar' : 'Marcar'} className="mt-3 grid h-6 w-6 shrink-0 place-items-center">
                      {elegidas.has(f.sku) ? <CheckSquare className="h-5 w-5 text-[var(--ls-mod-remesas)]" /> : <Square className="h-5 w-5 text-[var(--ls-t4)]" />}
                    </button>
                    <Producto asin={f.asin} sku={f.sku} nombre={f.nombre} variante={f.variante} lado={52} className="flex-1" extra={<Porque f={f} />} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pastilla tono={TRAMO[f.tramo].tono}>{TRAMO[f.tramo].texto}</Pastilla>
                    <DiasPastilla dias={f.diasQueQuedan} agotado={f.enAmazon <= 0 && f.tramo !== 'aparte'} plazo={plan.plazo} prefijo="Le quedan " sufijo=" d" />
                    {f.diasParaDecidir != null && <Decidir dias={f.diasParaDecidir} conTexto />}
                  </div>
                  <dl className="grid grid-cols-4 gap-2 text-[12px]">
                    <Dato t="En Amazon" v={entero(f.enAmazon)} />
                    <Dato t="Ventas/día" v={f.ritmo != null ? decimal(f.ritmo, 1) : '—'} />
                    <Dato t="De camino" v={entero(f.deCamino)} />
                    <Dato t="En prep." v={entero(f.enPreparacion)} />
                  </dl>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-[var(--ls-t3)]">
                      Mandar{f.coste != null && cantidadDe(f) > 0 && <> · <b className="text-[var(--ls-t1)]">{dinero(cantidadDe(f) * f.coste, moneda)}</b></>}
                    </span>
                    <CampoCantidad
                      valor={cantidadDe(f)}
                      propuesta={f.cantidad}
                      cajas={f.cajas}
                      multiplo={multiploObligado(f)}
                      onCambio={(n) => {
                        setCantidades((c) => ({ ...c, [f.sku]: n }))
                        if (n > 0) setElegidas((s) => new Set(s).add(f.sku))
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>

            {visibles.length > enPantalla.length && (
              <div className="border-t border-[var(--ls-linea)] p-3 text-center">
                <Boton variante="fantasma" onClick={() => setPagina((p) => p + 1)}>
                  Ver {Math.min(POR_PAGINA, visibles.length - enPantalla.length)} más (quedan {entero(visibles.length - enPantalla.length)})
                </Boton>
              </div>
            )}
          </div>
        )}

        {/* ---------------- barra de la selección ---------------- */}
        <div className="sticky bottom-3 z-[5]">
          {seleccion.length > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex min-w-0 flex-col gap-3 rounded-[14px] border p-3 shadow-[var(--ls-sombra-3)] backdrop-blur-0 sm:flex-row sm:items-center sm:justify-between"
              style={{ background: 'var(--ls-sup2)', borderColor: mezcla('var(--ls-mod-remesas)', 45) }}
            >
              <p className="min-w-0 text-[13px] text-[var(--ls-t2)]">
                <b className="text-[var(--ls-t1)]">{seleccion.length}</b> producto{seleccion.length === 1 ? '' : 's'} · <b className="text-[var(--ls-t1)]">{entero(totalSel.unidades)}</b> uds
                {totalSel.dinero > 0 && <> · <b className="text-[var(--ls-t1)]">{dinero(totalSel.dinero, moneda)}</b> a coste</>}
                {totalSel.sinCoste > 0 && <span className="text-[var(--ls-t4)]"> ({totalSel.sinCoste} sin coste)</span>}
              </p>
              <div className="flex items-center gap-2">
                <Boton variante="fantasma" onClick={() => setElegidas(new Set())}>Quitar</Boton>
                {cliente.puedeEditar && (
                  <Boton variante="primario" icono={ClipboardPlus} cargando={creando} onClick={crearPropuesta}>
                    Crear propuesta
                  </Boton>
                )}
              </div>
            </motion.div>
          ) : null}
        </div>
      </div>
    </MotionConfig>
  )
}

/* ------------------------------------------------------------------ */
/* Piezas                                                              */
/* ------------------------------------------------------------------ */

function Th({ children, derecha, titulo }: { children: React.ReactNode; derecha?: boolean; titulo?: string }) {
  return (
    <th title={titulo} className={cx('whitespace-nowrap px-2 py-3 font-medium', derecha ? 'text-right' : 'text-left', titulo && 'cursor-help')}>
      {children}
    </th>
  )
}

const Nada = () => <span className="text-[var(--ls-t4)]">—</span>

function Pastilla({ tono, children, className }: { tono: TonoEstado; children: React.ReactNode; className?: string }) {
  const c = COLOR_ESTADO[tono]
  return (
    <span
      className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-[9px] py-[3px] text-[12px] font-medium leading-none tabular-nums', className)}
      style={{ color: c, background: mezcla(c, 13), borderColor: mezcla(c, 28) }}
    >
      {children}
    </span>
  )
}

function DiasPastilla({ dias, agotado, plazo, prefijo = '', sufijo = '' }: { dias: number | null; agotado?: boolean; plazo?: { hastaLaVenta: number; margen: number } | null; prefijo?: string; sufijo?: string }) {
  if (agotado) return <Pastilla tono="rojo"><AlertTriangle className="h-3 w-3" aria-hidden />Agotado</Pastilla>
  if (dias == null) return <Nada />
  const tono = tonoDeDias(dias, plazo)
  return (
    <Pastilla tono={tono === 'gris' ? 'gris' : tono}>
      {tono === 'rojo' && <AlertTriangle className="h-3 w-3" aria-hidden />}
      {prefijo}
      {entero(dias)}
      {sufijo}
    </Pastilla>
  )
}

function Decidir({ dias, conTexto }: { dias: number | null; conTexto?: boolean }) {
  if (dias == null) return <Nada />
  const texto = dias < 0 ? `hace ${-dias} d` : dias === 0 ? 'hoy' : `en ${dias} d`
  const tono: TonoEstado = dias <= 0 ? 'rojo' : dias <= 7 ? 'ambar' : 'verde'
  return (
    <Pastilla tono={tono} className={cx(dias < 0 && 'font-semibold')}>
      {dias <= 0 && <AlertTriangle className="h-3 w-3" aria-hidden />}
      {conTexto ? `Decidir ${texto}` : texto}
    </Pastilla>
  )
}

function Porque({ f }: { f: FilaPlanificador }) {
  if (!f.porque && !f.ia) return null
  return (
    <span className="mt-[2px] flex min-w-0 items-center gap-1 text-[11.5px] leading-tight text-[var(--ls-t3)]">
      {f.ia && (
        <span title={`Ajuste de la IA: ${f.ia}`} className="shrink-0 text-[var(--ls-mod-remesas)]">
          <Sparkles className="h-3 w-3" aria-label="Ajustado por la IA" />
        </span>
      )}
      <span className="truncate" title={f.porque}>{f.porque}</span>
    </span>
  )
}

/**
 * Cuánto mandar. Con múltiplo (pestaña «Múltiplos») se escribe lo que se quiera y, al salir del campo o con Intro, se lleva al múltiplo
 * más cercano (nunca por debajo de uno): de 15 en 15, 40 → 45. Mientras se escribe, debajo dice en qué se va a quedar.
 */
function CampoCantidad({ valor, propuesta, cajas, multiplo, onCambio }: { valor: number; propuesta: number; cajas: number | null; multiplo: number | null; onCambio: (n: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  const k = multiploValido(multiplo)
  const escrito = texto !== null ? Math.max(0, Math.round(Number(texto) || 0)) : valor
  const fuera = k !== null && !esMultiplo(escrito, k)
  const cambiada = escrito !== propuesta
  const fijar = () => {
    if (texto === null) return
    onCambio(alMultiplo(escrito, k))
    setTexto(null)
  }
  const debajo = fuera
    ? `se queda en ${entero(alMultiplo(escrito, k))}`
    : cambiada
      ? `plan: ${entero(propuesta)}`
      : textoDeCajas(escrito, k) ?? (cajas ? `${entero(cajas)} caja${cajas === 1 ? '' : 's'}` : '\u00a0')
  return (
    <span className="inline-flex flex-col items-end gap-[2px]">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={k ?? 1}
        value={texto ?? (valor === 0 ? '' : valor)}
        placeholder="0"
        onChange={(e) => setTexto(e.target.value)}
        onBlur={fijar}
        onKeyDown={(e) => { if (e.key === 'Enter') fijar() }}
        aria-label={k ? `Unidades a mandar, de ${k} en ${k}` : 'Unidades a mandar'}
        title={k ? `Solo se manda de ${k} en ${k} (pestaña «Múltiplos»)` : undefined}
        className={cx(
          'h-9 w-[84px] rounded-[9px] border bg-[var(--ls-sup2)] px-2 text-right text-[13.5px] font-semibold tabular-nums text-[var(--ls-t1)] focus:outline-none',
          fuera || cambiada ? 'border-[var(--ls-e-ambar)]' : 'border-[var(--ls-linea)] focus:border-[var(--ls-mod-remesas)]',
        )}
      />
      <span className={cx('text-[10.5px]', fuera ? 'text-[var(--ls-e-ambar)]' : 'text-[var(--ls-t4)]')}>{debajo}</span>
    </span>
  )
}

function Dato({ t, v }: { t: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] text-[var(--ls-t4)]">{t}</dt>
      <dd className="truncate font-medium tabular-nums text-[var(--ls-t1)]">{v}</dd>
    </div>
  )
}

function Cifra({ t, v, fuerte }: { t: string; v: string; fuerte?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11.5px] text-[var(--ls-t4)]">{t}</p>
      <p className={cx('truncate tabular-nums', fuerte ? 'text-[19px] font-semibold text-[var(--ls-t1)]' : 'text-[14px] font-medium text-[var(--ls-t2)]')}>{v}</p>
    </div>
  )
}

function TarjetaActuar({
  r, moneda, hoy, activa, onClick,
}: { r: ReturnType<typeof resumenPlanificador>['actuar']; moneda: string; hoy: string; activa: boolean; onClick: () => void }) {
  const rojo = COLOR_ESTADO.rojo
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cx('group relative min-w-0 overflow-hidden rounded-[14px] border text-left shadow-[var(--ls-sombra-1)] transition-shadow hover:shadow-[var(--ls-sombra-2)] sm:col-span-2 xl:col-span-1', activa && 'ring-2')}
      style={{ borderColor: mezcla(rojo, 40), background: 'var(--ls-sup)', ['--tw-ring-color' as string]: mezcla(rojo, 55) }}
    >
      <div className="flex items-center gap-2 px-4 py-[10px] text-[13px] font-semibold text-white" style={{ background: `linear-gradient(110deg, ${mezcla(rojo, 95)}, ${mezcla('var(--ls-mod-remesas)', 85)})` }}>
        <AlertTriangle className="h-4 w-4" aria-hidden />
        Hay que mandar
        <span className="font-normal opacity-80">· este mes</span>
        <span className="ml-auto rounded-full bg-black/25 px-2 py-[2px] text-[11.5px] font-medium">
          {r.ya > 0 ? `${r.ya} urgente${r.ya === 1 ? '' : 's'}` : r.pronto > 0 ? `${r.pronto} pronto` : 'nada'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 p-4">
        <Cifra t="Productos" v={entero(r.referencias)} fuerte />
        <Cifra t="Dinero necesario" v={r.referencias ? dinero(r.coste, moneda) : '—'} fuerte />
        <Cifra t="Unidades" v={entero(r.unidades)} />
        <Cifra t="Ventas en riesgo" v={r.eurosEnRiesgo ? dinero(r.eurosEnRiesgo, moneda) : '—'} />
        {r.primeraDecision && (
          <p className="col-span-2 text-[12px] text-[var(--ls-t3)]">
            El primero tiene que salir antes del <b className="text-[var(--ls-t1)]">{fechaCorta(r.primeraDecision, hoy)}</b>
            {r.sinCoste > 0 && <> · {r.sinCoste} sin coste</>}
          </p>
        )}
      </div>
    </motion.button>
  )
}

function TarjetaBloque({
  i, titulo, icono: Icono, color, b, moneda, pista,
}: { i: number; titulo: string; icono: typeof Boxes; color: string; b: BloquePlanificador; moneda: string; pista: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.05 * i }}
      className="w-[78%] min-w-0 shrink-0 snap-start overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)] sm:w-auto sm:shrink"
    >
      <div className="flex items-center gap-2 px-4 py-[10px] text-[13px] font-semibold" style={{ background: mezcla(color, 16), color, borderBottom: `1px solid ${mezcla(color, 25)}` }}>
        <Icono className="h-4 w-4" aria-hidden />
        <span className="truncate">{titulo}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 p-4" title={pista}>
        <Cifra t="Unidades" v={entero(b.unidades)} fuerte />
        <Cifra t="A coste" v={b.unidades ? dinero(b.coste, moneda) : '—'} fuerte />
        <Cifra t="Productos" v={entero(b.referencias)} />
        <Cifra t="Ventas posibles" v={b.ventas ? dinero(b.ventas, moneda) : '—'} />
      </div>
    </motion.div>
  )
}

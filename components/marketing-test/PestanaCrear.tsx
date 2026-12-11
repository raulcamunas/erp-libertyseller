'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, CircleAlert, Rocket } from 'lucide-react'
import { AVISO, BOTON, CAMPO, COLOR_ESTADO, TABLA, TEXTO, TIPO, TITULO } from '@/lib/estilo/denso'
import { CAJA as TARJETA } from './piezas'
import { Cargando, Vacio } from '@/components/plataforma/comun'
import type { EstructuraCreada, FichaDeCuenta, ProductoDeAds } from '@/lib/ads/cuenta'
import type { CampanaPlan } from '@/lib/ads/estructura'
import type { FaltanDeProducto, ResultadoDeCampana } from '@/lib/ads/crear-estructura'
import { margenDeProducto, objetivosDesdeAcos, pujaBaseSugerida } from '@/lib/ads/margen'
import { fmt, llamar } from './llamar'
import { PanelDeSemillas } from './PanelDeSemillas'
import { CrearBrandsDisplay } from './CrearBrandsDisplay'

type Fila = CampanaPlan & { yaExiste: boolean }
interface Vista {
  campanas: Fila[]
  listaTruncada: boolean
}

const num = (s: string): number => {
  const t = s.trim()
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
}

/**
 * CREAR LA ESTRUCTURA DE 4 CAMPAÑAS DE UN PRODUCTO, a un clic y con la nomenclatura del SOP («ASIN | SKU | RESUMEN | ESTRATEGIA»):
 * AUTO RADAR · MANUAL AMPLIA · MANUAL EXACTA / DOMINIO · ATAQUE ASIN. Nacen ACTIVAS (Raúl, 30 nov 2026): se montan en pausa y se activan solas al terminar. Las manuales nacen sin keywords.
 * Primero se ve la vista previa —lo que se crearía y lo que ya existe—, y solo entonces se crea.
 */
export function PestanaCrear({ perfilId, moneda, irA }: { perfilId: string; moneda: string | null; irA: (pestana: string) => void }) {
  const [productos, setProductos] = useState<ProductoDeAds[] | null>(null)
  const [estructuras, setEstructuras] = useState<EstructuraCreada[]>([])
  const [ficha, setFicha] = useState<FichaDeCuenta | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [productoId, setProductoId] = useState('')
  const [presupuesto, setPresupuesto] = useState('')
  const [puja, setPuja] = useState('')
  const [vista, setVista] = useState<Vista | null>(null)
  const [resultados, setResultados] = useState<ResultadoDeCampana[] | null>(null)
  const [ocupado, setOcupado] = useState<'vista' | 'crear' | null>(null)
  const [faltan, setFaltan] = useState<{ productos: FaltanDeProducto[]; listaTruncada: boolean } | null>(null)
  const [errorFaltan, setErrorFaltan] = useState<string | null>(null)
  const [creandoFalta, setCreandoFalta] = useState<string | 'todo' | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([
        llamar<{ productos: ProductoDeAds[]; estructuras: EstructuraCreada[] }>(`/api/ads/cuenta/productos?perfilId=${perfilId}&ligero=1`),
        llamar<{ ficha: FichaDeCuenta }>(`/api/ads/cuenta/ficha?perfilId=${perfilId}`),
      ])
      setProductos(p.productos)
      setEstructuras(p.estructuras)
      setFicha(f.ficha)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido cargar.')
    }
  }, [perfilId])

  const cargarFaltan = useCallback(async () => {
    try {
      setFaltan(await llamar<{ productos: FaltanDeProducto[]; listaTruncada: boolean }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: { perfilId, accion: 'faltan' } }))
      setErrorFaltan(null)
    } catch (e) {
      setErrorFaltan(e instanceof Error ? e.message : 'No se ha podido comprobar qué falta.')
    }
  }, [perfilId])

  useEffect(() => {
    void cargar()
    void cargarFaltan()
  }, [cargar, cargarFaltan])

  /** Lo que se puede crear de un producto con un clic: tiene ya alguna campaña (de ahí sale el presupuesto) y se le puede calcular la puja base */
  function plan(f: FaltanDeProducto): { ok: true; presupuesto: number; puja: number } | { ok: false; motivo: string } {
    if (f.existentes.length === 0) return { ok: false, motivo: 'No tiene ninguna campaña: créalas con el formulario de abajo (hay que elegir presupuesto).' }
    if (f.presupuestoTotalSugerido == null) return { ok: false, motivo: 'Sus campañas no tienen presupuesto con el que calcular el de las nuevas: usa el formulario de abajo.' }
    const p = productos?.find((x) => x.id === f.productoId)
    if (!p || !ficha) return { ok: false, motivo: 'Producto sin cargar.' }
    const o = objetivosDesdeAcos(p.precio, p.acosObjetivoPct, ficha.gastoSinVentaX)
    const puja = pujaBaseSugerida(p.precio, o?.acosObjetivoPct ?? null)
    if (puja == null) return { ok: false, motivo: 'Falta el precio o el ACoS objetivo del producto para calcular la puja: ponlo en Productos.' }
    return { ok: true, presupuesto: f.presupuestoTotalSugerido, puja }
  }

  async function crearLoQueFalta(lista: FaltanDeProducto[]) {
    const hacer = lista.map((f) => ({ f, p: plan(f) })).filter((x): x is { f: FaltanDeProducto; p: { ok: true; presupuesto: number; puja: number } } => x.p.ok && x.f.faltan.length > 0)
    if (hacer.length === 0) return
    if (faltan?.listaTruncada) { toast.error('La cuenta tiene tantas campañas que no se han visto todas: no se crea nada para no duplicar.'); return }
    const total = hacer.reduce((a, x) => a + x.f.faltan.length, 0)
    const detalle = hacer.map((x) => `· ${x.f.resumen} (${x.f.asin}): ${x.f.faltan.join(', ')}`).join('\n')
    if (!window.confirm(`Se van a crear ${total} campaña${total === 1 ? '' : 's'} ACTIVA${total === 1 ? '' : 'S'} en la cuenta de Amazon Ads del cliente:\n\n${detalle}\n\nEmpiezan a gastar en cuanto se crean. ¿Seguimos?`)) return
    setCreandoFalta(lista.length === 1 ? lista[0].productoId : 'todo')
    let bien = 0
    let mal = 0
    let enPausa = 0
    try {
      for (const { f, p } of hacer) {
        const r = await llamar<{ resultados: ResultadoDeCampana[] }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: { perfilId, productoId: f.productoId, presupuestoDiario: p.presupuesto, pujaBase: p.puja, accion: 'crear' } })
        bien += r.resultados.filter((x) => x.estado === 'creada').length
        mal += r.resultados.filter((x) => x.estado === 'error').length
        enPausa += r.resultados.filter((x) => x.estado === 'creada' && x.activa === false).length
      }
      if (mal === 0 && enPausa === 0) toast.success(`${bien} campaña${bien === 1 ? '' : 's'} creada${bien === 1 ? '' : 's'} y activa${bien === 1 ? '' : 's'}.`)
      else if (mal === 0) toast.error(`${bien} creadas, pero ${enPausa} siguen en pausa porque no se han podido activar: actívalas desde Campañas.`)
      else toast.error(`${bien} creadas y ${mal} con error: mira el Log de cambios.`)
    } catch (e) {
      toast.error(`${e instanceof Error ? e.message : 'No se ha podido crear.'}${bien ? ` (ya se habían creado ${bien})` : ''}`)
    } finally {
      setCreandoFalta(null)
      await Promise.all([cargar(), cargarFaltan()])
    }
  }

  const producto = productos?.find((p) => p.id === productoId) ?? null
  const margen = useMemo(() => (producto ? margenDeProducto(producto) : null), [producto])
  // El ACoS objetivo es el que ha fijado una persona en el producto: ya no sale de la fase de la cuenta
  const objetivos = useMemo(() => (producto && ficha ? objetivosDesdeAcos(producto.precio, producto.acosObjetivoPct, ficha.gastoSinVentaX) : null), [producto, ficha])

  function elegir(id: string) {
    setProductoId(id)
    setVista(null)
    setResultados(null)
    const p = productos?.find((x) => x.id === id)
    const o = p && ficha ? objetivosDesdeAcos(p.precio, p.acosObjetivoPct, ficha.gastoSinVentaX) : null
    const sugerida = p ? pujaBaseSugerida(p.precio, o?.acosObjetivoPct ?? null) : null
    setPuja(sugerida == null ? '' : String(sugerida).replace('.', ','))
  }

  const cuerpo = (accion: 'previsualizar' | 'crear') => ({ perfilId, productoId, presupuestoDiario: num(presupuesto), pujaBase: num(puja), accion })

  async function verVistaPrevia() {
    setOcupado('vista')
    setResultados(null)
    try {
      setVista(await llamar<Vista>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: cuerpo('previsualizar') }))
    } catch (e) {
      setVista(null)
      toast.error(e instanceof Error ? e.message : 'No se ha podido preparar la vista previa.')
    } finally {
      setOcupado(null)
    }
  }

  async function crear() {
    if (!vista || !producto) return
    const nuevas = vista.campanas.filter((c) => !c.yaExiste)
    const total = nuevas.reduce((a, c) => a + c.presupuestoDiario, 0)
    const ok = window.confirm(
      `Se van a crear ${nuevas.length} campañas ACTIVAS en la cuenta de Amazon Ads del cliente para «${producto.resumen}» (${producto.asin}), con ${fmt(total)} ${moneda ?? ''} de presupuesto diario entre todas.\n\nEmpiezan a gastar en cuanto se crean. ¿Seguimos?`
    )
    if (!ok) return
    setOcupado('crear')
    try {
      const r = await llamar<{ resultados: ResultadoDeCampana[] }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: cuerpo('crear') })
      setResultados(r.resultados)
      const bien = r.resultados.filter((x) => x.estado === 'creada').length
      const mal = r.resultados.filter((x) => x.estado === 'error').length
      const enPausa = r.resultados.filter((x) => x.estado === 'creada' && x.activa === false).length
      if (mal === 0 && enPausa === 0) toast.success(`${bien} campañas creadas y activas.`)
      else if (mal === 0) toast.error(`${bien} creadas, pero ${enPausa} siguen en pausa porque no se han podido activar: mira el detalle.`)
      else toast.error(`${bien} creadas y ${mal} con error: mira el detalle.`)
      setVista(null)
      await Promise.all([cargar(), cargarFaltan()])
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido crear.')
    } finally {
      setOcupado(null)
    }
  }

  if (error) return <p className={`${AVISO.base} ${AVISO.conTono}`} style={{ borderLeftColor: COLOR_ESTADO.rojo }}>{error}</p>
  if (!productos || !ficha) return <Cargando />

  const activos = productos.filter((p) => p.activo)
  if (activos.length === 0) {
    return (
      <Vacio icono={<Rocket />} titulo="Primero hay que elegir un producto" accion={<button type="button" onClick={() => irA('productos')} className={`${BOTON.base} ${BOTON.alto} ${BOTON.primario}`}>Ir a Productos</button>}>
        Las campañas se crean para un producto de la cuenta, con su coste puesto.
      </Vacio>
    )
  }

  const hechas = producto ? estructuras.filter((e) => e.productoId === producto.id) : []
  const sinAcosObjetivo = !!producto && producto.acosObjetivoPct == null
  const puedeVer = !!producto && num(presupuesto) > 0 && num(puja) > 0

  return (
    <div className="flex max-w-[1100px] flex-col gap-2 pb-6">
      {!ficha.firmadaAt && (
        <div className={`${AVISO.base} ${AVISO.conTono}`} style={{ borderLeftColor: COLOR_ESTADO.ambar }}>
          <CircleAlert className={AVISO.icono} />
          <span>
            La ficha de cuenta <span className={AVISO.fuerte}>no está firmada</span>. Se pueden crear las campañas (nacen activas y empiezan a gastar), pero lo ideal es firmar antes los parámetros.{' '}
            <button type="button" className="underline" onClick={() => irA('ficha')}>Ir a la ficha</button>
          </span>
        </div>
      )}

      <section className={TARJETA.base}>
        <header className={TARJETA.cabecera}>
          <h2 className={TITULO.seccion}>Qué falta en esta cuenta</h2>
        </header>
        <div className={`${TARJETA.cuerpo} flex flex-col gap-2`}>
          {errorFaltan ? (
            <p className={`${TIPO.s} ${TEXTO.t3}`}>{errorFaltan}</p>
          ) : !faltan ? (
            <p className={`${TIPO.s} ${TEXTO.t3}`}>Leyendo las campañas de la cuenta…</p>
          ) : (
            (() => {
              const conHueco = faltan.productos.filter((f) => f.faltan.length > 0)
              const listos = conHueco.filter((f) => plan(f).ok)
              if (conHueco.length === 0) return <p className={`${TIPO.s} ${TEXTO.t2}`}>Todos los productos activos tienen las 5 campañas (Automática, Amplia, Exacta dominio, Exacta estabilidad y Ataque ASIN).</p>
              return (
                <>
                  <p className={`${TIPO.s} ${TEXTO.t3}`}>Se compara cada producto con la estructura de 5 campañas, reconociendo las que ya tiene aunque se llamen de otra forma. Se crean ACTIVAS y, con ellas, el agente ya tiene a dónde promover.</p>
                  <ul className="flex flex-col divide-y divide-[var(--linea,rgba(255,255,255,0.08))]">
                    {conHueco.map((f) => {
                      const pl = plan(f)
                      return (
                        <li key={f.productoId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <div className={`${TIPO.m} ${TEXTO.t1}`}>{f.resumen} <span className={TEXTO.t3}>· {f.asin}</span></div>
                            <div className={`${TIPO.s} ${TEXTO.t2}`}>
                              Falta{f.faltan.length === 1 ? '' : 'n'}: <strong>{f.faltan.map((r) => (r === 'MANUAL EXACTA / DOMINIO' ? 'Exacta dominio' : r === 'MANUAL EXACTA / ESTABILIDAD' ? 'Exacta estabilidad' : r === 'MANUAL AMPLIA' ? 'Amplia' : r === 'AUTO RADAR' ? 'Automática' : 'Ataque ASIN')).join(' · ')}</strong>
                              {f.existentes.length > 0 && <span className={TEXTO.t3}> · ya tiene {f.existentes.length}</span>}
                            </div>
                            {!pl.ok && <div className={`${TIPO.s} ${TEXTO.t3}`}>{pl.motivo}</div>}
                          </div>
                          {pl.ok && (
                            <button type="button" disabled={creandoFalta !== null} onClick={() => crearLoQueFalta([f])} className={`${BOTON.base} ${BOTON.alto} ${BOTON.secundario}`}>
                              {creandoFalta === f.productoId ? 'Creando…' : `Crear ${f.faltan.length === 1 ? 'la que falta' : `las ${f.faltan.length} que faltan`}`}
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {listos.length > 1 && (
                    <div>
                      <button type="button" disabled={creandoFalta !== null} onClick={() => crearLoQueFalta(listos)} className={`${BOTON.base} ${BOTON.alto} ${BOTON.primario}`}>
                        {creandoFalta === 'todo' ? 'Creando…' : `Crear todo lo que falta (${listos.reduce((a, f) => a + f.faltan.length, 0)} campañas en ${listos.length} productos)`}
                      </button>
                    </div>
                  )}
                </>
              )
            })()
          )}
        </div>
      </section>

      <section className={TARJETA.base}>
        <header className={TARJETA.cabecera}>
          <h2 className={TITULO.seccion}>1 · Producto, presupuesto y puja</h2>
        </header>
        <div className={`${TARJETA.cuerpo} flex flex-col gap-3`}>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className={CAMPO.contenedor}>
              <label className={CAMPO.etiqueta} htmlFor="c-producto">Producto</label>
              <select id="c-producto" value={productoId} onChange={(e) => elegir(e.target.value)} className={CAMPO.input}>
                <option value="">Elige un producto…</option>
                {activos.map((p) => (
                  <option key={p.id} value={p.id}>{p.resumen} · {p.asin}</option>
                ))}
              </select>
            </div>
            <div className={CAMPO.contenedor}>
              <label className={CAMPO.etiqueta} htmlFor="c-pres">Presupuesto diario total del producto ({moneda ?? '€'})</label>
              <input id="c-pres" inputMode="decimal" value={presupuesto} onChange={(e) => { setPresupuesto(e.target.value); setVista(null) }} className={`${CAMPO.input} ${CAMPO.numero}`} placeholder="20" />
              <p className={CAMPO.nota}>Se reparte entre las 5 campañas según el SOP (Amplia 35 · Auto 15 · Exacta dominio 15 · Exacta estabilidad 10 · Ataque 10, normalizado).{ficha.presupuestoMensual ? ` Mensual de la ficha: ${fmt(ficha.presupuestoMensual)} (≈ ${fmt(ficha.presupuestoMensual / 30.4)} al día entre todos los productos).` : ''}</p>
            </div>
            <div className={CAMPO.contenedor}>
              <label className={CAMPO.etiqueta} htmlFor="c-puja">Puja base ({moneda ?? '€'})</label>
              <input id="c-puja" inputMode="decimal" value={puja} onChange={(e) => { setPuja(e.target.value); setVista(null) }} className={`${CAMPO.input} ${CAMPO.numero}`} placeholder="0,80" />
              <p className={CAMPO.nota}>Punto de partida: precio × ACoS objetivo × 10 % de conversión. Edítala: la conversión real se conoce después.</p>
            </div>
          </div>

          {producto && (
            <div className={`${TIPO.s} ${TEXTO.t2}`}>
              {objetivos ? (
                <>
                  ACoS objetivo <strong className={TEXTO.t1}>{fmt(objetivos.acosObjetivoPct, 1)} %</strong> · CPA objetivo <strong className={TEXTO.t1}>{fmt(objetivos.cpaObjetivo)}</strong> · gasto sin venta antes de negativizar {fmt(objetivos.gastoMaximoSinVenta)}
                  {margen && margen.acosEquilibrioPct > 0 && <> · equilibrio {fmt(margen.acosEquilibrioPct, 1)} %</>}
                  {margen && margen.acosEquilibrioPct > 0 && objetivos.acosObjetivoPct > margen.acosEquilibrioPct && <span style={{ color: COLOR_ESTADO.ambar }}> · ojo: el objetivo está por encima del equilibrio</span>}
                </>
              ) : sinAcosObjetivo ? (
                <span style={{ color: COLOR_ESTADO.ambar }}>
                  Este producto no tiene ACoS objetivo: puedes crear las campañas igualmente, pero el motor no le propondrá nada hasta que lo fijes en <button type="button" className="underline" onClick={() => irA('productos')}>Productos</button>.
                </span>
              ) : (
                <span className={TEXTO.t3}>Falta el precio del producto para calcular su CPA objetivo.</span>
              )}
            </div>
          )}

          {hechas.length > 0 && (
            <div className={`${TIPO.s} ${TEXTO.t3}`}>
              Este producto ya tiene {hechas.length} campaña{hechas.length === 1 ? '' : 's'} creada{hechas.length === 1 ? '' : 's'} desde el ERP: {hechas.map((h) => h.rol).join(', ')}.
            </div>
          )}

          <div>
            <button type="button" disabled={!puedeVer || ocupado !== null} onClick={verVistaPrevia} className={`${BOTON.base} ${BOTON.alto} ${BOTON.secundario}`}>
              {ocupado === 'vista' ? 'Leyendo la cuenta…' : 'Ver vista previa'}
            </button>
          </div>
        </div>
      </section>

      {vista && (
        <section className={TARJETA.base}>
          <header className={TARJETA.cabecera}>
            <h2 className={TITULO.seccion}>2 · Lo que se creará</h2>
          </header>
          <div className={`${TARJETA.cuerpo} flex flex-col gap-2`}>
            {vista.listaTruncada && (
              <div className={`${AVISO.base} ${AVISO.conTono}`} style={{ borderLeftColor: COLOR_ESTADO.ambar }}>
                <CircleAlert className={AVISO.icono} />
                <span>La cuenta tiene tantas campañas que no se han podido ver todas: puede que alguna de estas ya exista. No se podrá crear hasta revisarlo.</span>
              </div>
            )}
            <div className={TABLA.caja} style={{ maxHeight: 'none' }}>
              <table className={TABLA.tabla}>
                <thead>
                  <tr>
                    {['Campaña', 'Tipo', 'Presupuesto / día', 'Puja', 'Top búsquedas', 'Grupo', 'Estado'].map((h, i) => (
                      <th key={h} className={`${TABLA.cabecera} ${i >= 2 && i <= 4 ? TABLA.derecha : ''}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {vista.campanas.map((c) => (
                    <tr key={c.rol} className={TABLA.fila}>
                      <td className={TABLA.celda}>
                        <div className={`${TEXTO.t1} font-medium`}>{c.nombre}</div>
                        <div className={`${TIPO.xs} ${TEXTO.t3} whitespace-normal max-w-[430px]`}>{c.nota}</div>
                      </td>
                      <td className={TABLA.celda}>{c.targetingType === 'AUTO' ? 'Automática' : 'Manual'}</td>
                      <td className={`${TABLA.celda} ${TABLA.numero}`}>{fmt(c.presupuestoDiario)} <span className={TEXTO.t4}>({fmt(c.repartoPct, 0)} %)</span></td>
                      <td className={`${TABLA.celda} ${TABLA.numero}`}>{fmt(c.pujaBase)}</td>
                      <td className={`${TABLA.celda} ${TABLA.numero}`}>{c.topBusquedasPct} %</td>
                      <td className={TABLA.celda}>{c.grupo}</td>
                      <td className={TABLA.celda}>{c.yaExiste ? <span className={TEXTO.t3}>Ya existe</span> : <span style={{ color: COLOR_ESTADO.verde }}>Se crea</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={`${TIPO.xs} ${TEXTO.t3}`}>
              Puja dinámica «solo reducir» en todas. Cada campaña lleva su grupo de anuncios con el producto; la automática, además, sus grupos de segmentación configurados. Las keywords, los ASIN rivales y las
              negativas se cargan después, en el paso 3 de abajo, antes de activar nada.
            </p>
            <div>
              <button type="button" disabled={ocupado !== null || vista.listaTruncada || vista.campanas.every((c) => c.yaExiste)} onClick={crear} className={`${BOTON.base} ${BOTON.alto} ${BOTON.primario}`}>
                <Rocket className="h-3 w-3" /> {ocupado === 'crear' ? 'Creando en Amazon…' : `Crear ${vista.campanas.filter((c) => !c.yaExiste).length} campañas activas`}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Con qué arrancan: palabras, ASIN y negativas. Para un producto que ya tiene sus campañas (creadas desde el ERP o con la nomenclatura) */}
      {producto && num(puja) > 0 && <PanelDeSemillas key={producto.id} perfilId={perfilId} productoId={producto.id} pujaBase={num(puja)} moneda={moneda} />}

      {resultados && (
        <section className={TARJETA.base}>
          <header className={TARJETA.cabecera}>
            <h2 className={TITULO.seccion}>Resultado</h2>
            <button type="button" onClick={() => irA('log')} className={`${BOTON.base} ${BOTON.secundario} ml-auto`}>Ver el log</button>
          </header>
          <div className={`${TARJETA.cuerpo} flex flex-col gap-[6px]`}>
            {resultados.map((r) => (
              <div key={r.rol} className="flex items-start gap-2">
                {r.estado === 'error' ? <CircleAlert className="mt-[2px] h-[13px] w-[13px] shrink-0" style={{ color: COLOR_ESTADO.rojo }} /> : <CheckCircle2 className="mt-[2px] h-[13px] w-[13px] shrink-0" style={{ color: r.estado === 'creada' ? (r.activa === false ? COLOR_ESTADO.ambar : COLOR_ESTADO.verde) : COLOR_ESTADO.gris }} />}
                <div className={TIPO.s}>
                  <div className={TEXTO.t1}>{r.nombre}</div>
                  <div className={TEXTO.t3}>{r.estado === 'creada' ? (r.activa === false ? r.error ?? 'Creada, pero sigue en pausa.' : 'Creada y activa.') : r.estado === 'ya-existia' ? 'Ya existía: no se ha tocado.' : r.error}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <CrearBrandsDisplay perfilId={perfilId} productos={activos} moneda={moneda} productoInicial={productoId} />
    </div>
  )
}

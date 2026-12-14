'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Calculator, Download, FlaskConical, Globe, Info, Loader2, Package, Plus, Receipt, Settings, SlidersHorizontal, Trash2, Upload, Wallet } from 'lucide-react'
import { PanelLateral } from '@/components/ui-ls'
import { marketplaceById } from '@/lib/types/amazon'
import { AJUSTES_POR_DEFECTO, normalizarAjustes, type AjustesCuenta } from '@/lib/ventas/ajustes'
import type { CuentaDelPanel } from '@/lib/ventas/panel-servidor'
import { Marco, TARJETA } from './TableroVentas'
import { Inicial } from './SelectorDeCuenta'
import { euros, fechaCorta } from './piezas'
import type { EstadoCostesReglas, FilaCalculo, PasadaCostes } from '@/lib/ventas/costes-reglas-servidor'
import type { EstadoCostesErp, FilaCosteErp, PasadaCostesErp } from '@/lib/ventas/costes-erp-servidor'

/**
 * VENTAS · CONFIGURACIÓN (como «General → Cuentas» de Sellerboard, sin las conexiones de eBay, TikTok…): todas las cuentas del panel y, al pulsar
 * «Configuración» en una, sus ajustes por pestañas (IVA, FBM Pick & Pack, Lógica de cálculo, Otras). Solo lo que de verdad cambia las cuentas.
 */

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init })
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null
  if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
  return j as T
}
const enviar = <T,>(cuerpo: Record<string, unknown>) => pedir<T>('/api/ventas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
const nombre = (c: CuentaDelPanel) => c.cliente ?? c.nombre

export function ConfiguracionVentas() {
  const [cuentas, setCuentas] = useState<CuentaDelPanel[] | null>(null)
  const [libres, setLibres] = useState<Array<{ id: string; nombre: string; cliente: string | null }>>([])
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<CuentaDelPanel | null>(null)
  const [anadir, setAnadir] = useState(false)
  const cargar = useCallback(() => {
    pedir<{ cuentas: CuentaDelPanel[]; libres: typeof libres }>('/api/ventas?que=cuentas')
      .then((r) => {
        setCuentas([...r.cuentas].sort((a, b) => nombre(a).localeCompare(nombre(b), 'es')))
        setLibres(r.libres ?? [])
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(() => cargar(), [cargar])

  return (
    <Marco
      titulo="Configuración"
      subtitulo="Las cuentas del panel y cómo se calcula cada una: IVA, preparación de pedidos FBM, margen y flujo de caja"
      icono={Settings}
      acciones={
        libres.length > 0 && (
          <button type="button" onClick={() => setAnadir((x) => !x)} className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[var(--ls-linea)] px-4 text-[12.5px] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
            <Plus className="h-[14px] w-[14px]" /> Añadir cuenta
          </button>
        )
      }
    >
      {error && <p className="mb-4 rounded-[12px] border border-[color-mix(in_srgb,#F87171_40%,transparent)] px-4 py-3 text-[12.5px] text-[#F87171]">{error}</p>}
      {anadir && (
        <div className={`${TARJETA} mb-4 p-4`}>
          <div className="mb-2 text-[12.5px] text-[var(--ls-t3)]">Cuentas de Amazon conectadas que aún no están en el panel (la lectura empieza sola en la próxima pasada):</div>
          <div className="flex flex-wrap gap-2">
            {libres.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={async () => {
                  await enviar({ accion: 'anadir', cuenta: l.id }).catch((e) => setError(String(e)))
                  setAnadir(false)
                  cargar()
                }}
                className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] px-3 text-[12.5px] text-[var(--ls-t2)] hover:border-[#F26212] hover:text-[var(--ls-t1)]"
              >
                <Plus className="h-[13px] w-[13px]" /> {l.cliente ?? l.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={`${TARJETA} overflow-hidden`}>
        {!cuentas ? (
          <div className="m-4 h-[240px] animate-pulse rounded-[14px] bg-[var(--ls-sup2)]" />
        ) : (
          cuentas.map((c, i) => (
            <motion.div key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="flex flex-col gap-3 border-b border-[var(--ls-linea)] px-4 py-4 last:border-0 sm:flex-row sm:items-center sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Inicial texto={nombre(c)} emoji={c.emoji} />
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--ls-t1)]">{nombre(c)}</div>
                  <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-[var(--ls-t4)]">
                    <Globe className="h-[12px] w-[12px]" />
                    {c.mercados.length ? c.mercados.map((m) => marketplaceById(m)?.countryCode ?? m).join(' · ') : 'Sin mercados'}
                    {c.nombre !== nombre(c) && <span>· {c.nombre}</span>}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-[6px]">
                <Chip>{c.ivaPorPais ? 'IVA de cada país (OSS)' : `IVA ${c.iva} %`}</Chip>
                {!c.ajustes.ivaVentas && <Chip>Sin IVA en ventas</Chip>}
                {!c.ajustes.tarifasConIva && <Chip>Tarifas con IVA no recuperable</Chip>}
                {c.ajustes.ivaPublicidad && <Chip>IVA en publicidad</Chip>}
                {(c.ajustes.pickPaquete > 0 || c.ajustes.pickArticulo > 0) && <Chip>Pick & Pack</Chip>}
                {c.ajustes.margenSobreNeto && <Chip>Margen sobre netas</Chip>}
                {c.ajustes.flujoDesde && <Chip>Pagos desde {fechaCorta(c.ajustes.flujoDesde)}</Chip>}
              </div>
              <button type="button" onClick={() => setAbierta(c)} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] px-3 text-[12.5px] text-[var(--ls-acc)] hover:bg-[var(--ls-sup2)]">
                <SlidersHorizontal className="h-[14px] w-[14px]" /> Configuración
              </button>
            </motion.div>
          ))
        )}
        {cuentas?.length === 0 && <p className="px-5 py-10 text-center text-[13px] text-[var(--ls-t4)]">Aún no hay cuentas en el panel.</p>}
      </div>

      <AjustesDeCuenta
        cuenta={abierta}
        onCerrar={() => setAbierta(null)}
        onGuardado={() => {
          setAbierta(null)
          cargar()
        }}
      />
    </Marco>
  )
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-[9px] py-[3px] text-[11px] text-[var(--ls-t3)]">{children}</span>
}

type Pestana = 'iva' | 'pick' | 'logica' | 'otras'
const PESTANAS: Array<[Pestana, string, typeof Receipt]> = [
  ['iva', 'IVA', Receipt],
  ['pick', 'FBM Pick & Pack', Package],
  ['logica', 'Lógica de cálculo', Calculator],
  ['otras', 'Otras', Wallet],
]

function AjustesDeCuenta({ cuenta, onCerrar, onGuardado }: { cuenta: CuentaDelPanel | null; onCerrar: () => void; onGuardado: () => void }) {
  const [pestana, setPestana] = useState<Pestana>('iva')
  const [a, setA] = useState<AjustesCuenta>(AJUSTES_POR_DEFECTO)
  const [iva, setIva] = useState('21')
  const [porPais, setPorPais] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [buzones, setBuzones] = useState<Array<{ id: string; direccion: string }>>([])
  useEffect(() => {
    if (!cuenta || buzones.length) return
    pedir<{ buzones: Array<{ id: string; direccion: string }> }>('/api/ventas?que=buzones')
      .then((r) => setBuzones(r.buzones))
      .catch(() => undefined)
  }, [cuenta, buzones.length])
  useEffect(() => {
    if (!cuenta) return
    setA(normalizarAjustes(cuenta.ajustes))
    setIva(String(cuenta.iva).replace('.', ','))
    setPorPais(cuenta.ivaPorPais)
    setPestana('iva')
    setError(null)
  }, [cuenta])
  const cambiar = <K extends keyof AjustesCuenta>(k: K, v: AjustesCuenta[K]) => setA((x) => ({ ...x, [k]: v }))
  const num = (t: string) => {
    const x = t.replace(/\s|€/g, '')
    const n = Number(x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : x)
    return Number.isFinite(n) ? n : NaN
  }

  const guardar = async () => {
    if (!cuenta) return
    const pct = num(iva)
    if (!Number.isFinite(pct) || pct < 0 || pct > 30) {
      setError('El IVA de la cuenta tiene que ir de 0 a 30.')
      setPestana('iva')
      return
    }
    if ((a.informeCorreo && !a.informeBuzon) || (!a.informeCorreo && a.informeBuzon)) {
      setError('Para el informe diario hacen falta el correo y el buzón desde el que sale.')
      setPestana('otras')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      await enviar({ accion: 'ajustes', cuenta: cuenta.id, ajustes: a })
      if (pct !== cuenta.iva) await enviar({ accion: 'iva', cuenta: cuenta.id, iva: pct })
      if (porPais !== cuenta.ivaPorPais) await enviar({ accion: 'iva-pais', cuenta: cuenta.id, porPais })
      onGuardado()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <PanelLateral
      abierto={Boolean(cuenta)}
      onCambio={(x) => !x && onCerrar()}
      titulo={cuenta ? `Ajustes · ${nombre(cuenta)}` : 'Ajustes'}
      descripcion="Cómo se calculan el beneficio y el flujo de caja de esta cuenta. Cambia el tablero, Productos y el flujo de caja al momento."
      icono={Settings}
      acento="marca"
      ancho={640}
      pie={
        <div className="flex items-center justify-end gap-2">
          {error && <span className="mr-auto text-[12px] text-[#F87171]">{error}</span>}
          <button type="button" onClick={onCerrar} className="h-11 rounded-[11px] border border-[var(--ls-linea)] px-4 text-[13px] text-[var(--ls-t2)]">
            Cancelar
          </button>
          <button type="button" disabled={guardando} onClick={guardar} className="inline-flex h-11 items-center gap-2 rounded-[11px] px-5 text-[13px] font-semibold text-[#141414] disabled:opacity-60" style={{ background: 'linear-gradient(135deg,#F26212,#FF8A3D)' }}>
            {guardando && <Loader2 className="h-[14px] w-[14px] animate-spin" />} Aplicar
          </button>
        </div>
      }
    >
      <div className="-mt-1 mb-4 flex gap-1 overflow-x-auto border-b border-[var(--ls-linea)]">
        {PESTANAS.map(([k, t, Icono]) => (
          <button key={k} type="button" onClick={() => setPestana(k)} className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-[9px] text-[12.5px] ${pestana === k ? 'border-[#F26212] text-[var(--ls-t1)]' : 'border-transparent text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}>
            <Icono className="h-[13px] w-[13px]" /> {t}
          </button>
        ))}
      </div>

      {pestana === 'iva' && (
        <div className="flex flex-col">
          <Seccion titulo="IVA sobre las ventas">
            <Fila etiqueta="IVA de la cuenta" ayuda="El que se quita a las ventas (y a las tarifas, si llevan IVA recuperable).">
              <div className="flex items-center gap-2">
                <input value={iva} onChange={(e) => setIva(e.target.value)} inputMode="decimal" className={`${CAMPO} w-[80px] text-right`} />
                <span className="text-[12.5px] text-[var(--ls-t3)]">%</span>
              </div>
            </Fila>
            <Fila etiqueta="Considerar para IVA" ayuda="Descontar el IVA de las ventas desde la fecha de inicio (antes, sin IVA).">
              <div className="flex items-center gap-3">
                <Casilla valor={a.ivaVentas} onCambio={(v) => cambiar('ivaVentas', v)} />
                <input type="date" disabled={!a.ivaVentas} value={a.ivaVentasDesde ?? ''} onChange={(e) => cambiar('ivaVentasDesde', e.target.value || null)} className={`${CAMPO} w-[160px]`} title="Fecha de inicio (vacío = siempre)" />
              </div>
            </Fila>
            <Fila etiqueta="Ventanilla única de la Unión (OSS)" ayuda="Cada venta lleva el IVA de su país (Francia 20 %, Alemania 19 %, Italia 22 %…).">
              <Casilla valor={porPais} onCambio={setPorPais} />
            </Fila>
            <Fila etiqueta="Servicio de cálculo del IVA de Amazon (VCS)" ayuda="El IVA que Amazon calcula y factura en cada pedido (y devuelve en cada reembolso), en vez de calcularlo con el %. Los pedidos que Amazon aún no ha cobrado se calculan con el %.">
              <Casilla valor={a.vcs} onCambio={(v) => cambiar('vcs', v)} />
            </Fila>
            <Fila etiqueta="IVA solo en los pedidos enviados al país de la cuenta" ayuda="Como Sellerboard: lo que Amazon envía a otro país (de Amazon.es a Portugal, por ejemplo) se cuenta sin IVA. Apágalo si declaras el IVA de esas ventas (con «Ventanilla única» o con el IVA de aquí).">
              <Casilla valor={a.ivaSoloPais} onCambio={(v) => cambiar('ivaSoloPais', v)} />
            </Fila>
            {a.ivaSoloPais && (
              <Fila etiqueta="Ventanilla única de la Unión (OSS)" ayuda="Como Sellerboard: lo enviado a otro país de la UE sí lleva IVA, el de ese país (el que calcula Amazon en cada pedido). Lo que sale de la UE (Suiza, Reino Unido…) sigue sin él. Enciéndelo si declaras esas ventas con la ventanilla única.">
                <Casilla valor={a.oss} onCambio={(v) => cambiar('oss', v)} />
              </Fila>
            )}
          </Seccion>
          <Seccion titulo="IVA sobre las comisiones de Amazon">
            <Fila etiqueta="Las tarifas de Amazon incluyen el IVA y podré recuperarlo" ayuda="Las tarifas se cuentan sin su IVA desde la fecha de inicio. Apagado: se cuentan enteras.">
              <div className="flex items-center gap-3">
                <Casilla valor={a.tarifasConIva} onCambio={(v) => cambiar('tarifasConIva', v)} />
                <input type="date" disabled={!a.tarifasConIva} value={a.tarifasIvaDesde ?? ''} onChange={(e) => cambiar('tarifasIvaDesde', e.target.value || null)} className={`${CAMPO} w-[160px]`} title="Fecha de inicio (vacío = siempre)" />
              </div>
            </Fila>
          </Seccion>
          <Seccion titulo="IVA sobre los gastos de publicidad">
            <Fila etiqueta="Agregar IVA local a los costes de publicidad" ayuda={`La publicidad se cuenta con el ${iva || '21'} % de IVA encima (Amazon Ads factura sin IVA).`}>
              <Casilla valor={a.ivaPublicidad} onCambio={(v) => cambiar('ivaPublicidad', v)} />
            </Fila>
          </Seccion>
        </div>
      )}

      {pestana === 'pick' && (
        <div className="flex flex-col">
          <p className="mb-3 text-[12.5px] text-[var(--ls-t3)]">Lo que cuesta preparar cada pedido FBM (los que envía el cliente). Se resta como «FBM Pick &amp; Pack», aparte del coste de envío.</p>
          <Seccion titulo="Coste de preparación">
            <Fila etiqueta="Coste por paquete">
              <Dinero valor={a.pickPaquete} onCambio={(v) => cambiar('pickPaquete', v ?? 0)} />
            </Fila>
            <Fila etiqueta="Precio por artículo">
              <Dinero valor={a.pickArticulo} onCambio={(v) => cambiar('pickArticulo', v ?? 0)} />
            </Fila>
            <Fila etiqueta="Precio diferente para los X primeros artículos" ayuda="Ej.: el primer artículo de cada pedido a 0,80 € y los siguientes al precio de arriba.">
              <Casilla valor={a.pickPrimeros != null} onCambio={(v) => setA((x) => ({ ...x, pickPrimeros: v ? 1 : null, pickPrecioPrimeros: v ? (x.pickPrecioPrimeros ?? 0) : null }))} />
            </Fila>
            <Fila etiqueta="Número de artículos">
              <input disabled={a.pickPrimeros == null} value={a.pickPrimeros ?? ''} onChange={(e) => cambiar('pickPrimeros', Math.max(1, Math.round(Number(e.target.value) || 1)))} inputMode="numeric" className={`${CAMPO} w-[100px] text-right`} />
            </Fila>
            <Fila etiqueta="Precio por artículo (los primeros)">
              <Dinero valor={a.pickPrecioPrimeros} desactivado={a.pickPrimeros == null} onCambio={(v) => cambiar('pickPrecioPrimeros', v)} />
            </Fila>
          </Seccion>
          <Nota>
            Ejemplo con lo puesto: un pedido de 2 artículos cuesta{' '}
            <b className="text-[var(--ls-t1)]">
              {euros(a.pickPaquete + (a.pickPrimeros && a.pickPrecioPrimeros != null ? Math.min(2, a.pickPrimeros) * a.pickPrecioPrimeros + Math.max(0, 2 - a.pickPrimeros) * a.pickArticulo : 2 * a.pickArticulo))}
            </b>
            .
          </Nota>
        </div>
      )}

      {pestana === 'logica' && (
        <div className="flex flex-col">
          <Seccion titulo="Cómo se calcula">
            <Fila etiqueta="Utilizar las ventas netas para calcular el margen" ayuda="Margen = ganancia neta ÷ ventas sin IVA. Apagado: ÷ ventas con IVA (como hasta ahora).">
              <Casilla valor={a.margenSobreNeto} onCambio={(v) => cambiar('margenSobreNeto', v)} />
            </Fila>
            <Fila etiqueta="Ignorar órdenes multicanal" ayuda="Los envíos de Logística multicanal (pedidos de otras tiendas que sirve Amazon) nunca cuentan como ventas.">
              <span className="text-[12px] text-[var(--ls-t4)]">Siempre</span>
            </Fila>
            <Fila etiqueta="Ignorar reembolsos aplazados hasta que se liberen" ayuda="Amazon no da los movimientos aplazados hasta que los libera: los reembolsos cuentan el día en que se liberan.">
              <span className="text-[12px] text-[var(--ls-t4)]">Siempre</span>
            </Fila>
            <Fila etiqueta="No mostrar la devolución del envío y el envoltorio de FBA" ayuda="No cambia el beneficio: el desglose no los separa del resto de lo devuelto.">
              <span className="text-[12px] text-[var(--ls-t4)]">Siempre</span>
            </Fila>
            <Fila etiqueta="Ignorar costes FBA de envíos entrantes" ayuda="El transporte y la colocación de los envíos a Amazon no cuentan como gasto (sí en el pago estimado).">
              <Casilla valor={a.ignorarEntrantes} onCambio={(v) => cambiar('ignorarEntrantes', v)} />
            </Fila>
            <Fila etiqueta="Aplicar las tarifas de almacenamiento a" ayuda="Amazon cobra a principios de mes el almacenamiento del mes anterior.">
              <select value={a.almacenamiento} onChange={(e) => cambiar('almacenamiento', e.target.value === 'corresponde' ? 'corresponde' : 'cobro')} className={`${CAMPO} w-[220px] text-[16px] sm:text-[13px]`}>
                <option value="cobro">Mes en el que Amazon cobra la tarifa</option>
                <option value="corresponde">Mes al que corresponde (retroactivamente)</option>
              </select>
            </Fila>
            <Fila etiqueta="Amortizar las tarifas de Amazon diariamente" ayuda="Almacenamiento y suscripción repartidos entre los días de su mes, en vez de todo el día del cobro.">
              <Casilla valor={a.amortizar} onCambio={(v) => cambiar('amortizar', v)} />
            </Fila>
            <Fila etiqueta="Asume que las devoluciones pendientes no están a la venta (afecta a los COGS)" ayuda="Solo se recupera el coste de lo que ya ha vuelto vendible al almacén. Apagado: el de todo lo reembolsado, menos lo que vuelve inservible.">
              <Casilla valor={a.devolucionesPendientes} onCambio={(v) => cambiar('devolucionesPendientes', v)} />
            </Fila>
            <Fila etiqueta="COGS para unidades sobrevendidas (FIFO)" ayuda="Con lotes de COGS (abajo), lo que se vende sin lote que lo cubra.">
              <select value={a.fifoSobrevendidas} onChange={(e) => cambiar('fifoSobrevendidas', e.target.value === 'cero' || e.target.value === 'fijo' ? e.target.value : 'ultimo')} className={`${CAMPO} w-[160px] text-[16px] sm:text-[13px]`}>
                <option value="ultimo">Último lote</option>
                <option value="cero">Cero</option>
                <option value="fijo">Fijo (el COGS de la ficha)</option>
              </select>
            </Fila>
            <Fila etiqueta="Coste de envío FBM para pedidos con varios productos" ayuda="Con perfiles de envío: un envío por pedido, o la suma de lo de cada producto.">
              <select value={a.envioVarios} onChange={(e) => cambiar('envioVarios', e.target.value === 'suma' ? 'suma' : 'uno')} className={`${CAMPO} w-[220px] text-[16px] sm:text-[13px]`}>
                <option value="uno">Un solo envío por pedido</option>
                <option value="suma">Suma de los costes de todos los productos</option>
              </select>
            </Fila>
          </Seccion>
          {cuenta && <HistorialDeCostes cuenta={cuenta.id} />}
          {cuenta && <LotesDeCoste cuenta={cuenta.id} />}
          {cuenta && <CostesPorReglas cuenta={cuenta.id} />}
          {cuenta && <CostesDelErp cuenta={cuenta.id} />}
        </div>
      )}

      {pestana === 'otras' && (
        <div className="flex flex-col">
          <Seccion titulo="Flujo de caja">
            <Fila etiqueta="Considerar pagos de Amazon a partir de" ayuda="Los pagos anteriores no cuentan en el flujo de caja (vacío = todos los de los últimos 2 años).">
              <input type="date" value={a.flujoDesde ?? ''} onChange={(e) => cambiar('flujoDesde', e.target.value || null)} className={`${CAMPO} w-[160px]`} />
            </Fila>
          </Seccion>
          <Seccion titulo="Informes y panel">
            <Fila etiqueta="Enviar informes de ventas todos los días" ayuda="Cada mañana (desde las 8): lo de ayer comparado con el mismo día de la semana anterior.">
              <div className="flex flex-col items-end gap-2">
                <input value={a.informeCorreo ?? ''} onChange={(e) => cambiar('informeCorreo', e.target.value || null)} placeholder="correo@ejemplo.com" inputMode="email" className={`${CAMPO} w-[220px] text-[16px] sm:text-[13px]`} />
                <select value={a.informeBuzon ?? ''} onChange={(e) => cambiar('informeBuzon', e.target.value || null)} className={`${CAMPO} w-[220px] text-[16px] sm:text-[13px]`}>
                  <option value="">Enviar desde…</option>
                  {buzones.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.direccion}
                    </option>
                  ))}
                </select>
              </div>
            </Fila>
            <Fila etiqueta="Habilitar el cambio de moneda en el panel" ayuda="Un selector en el tablero para ver las cifras en dólares, libras, zlotys… con el cambio del día.">
              <Casilla valor={a.cambioMoneda} onCambio={(v) => cambiar('cambioMoneda', v)} />
            </Fila>
            <Fila etiqueta="Ignorar listados inactivos" ayuda="En Productos, el filtro «Mostrar inactivos» (por defecto se ocultan).">
              <span className="text-[12px] text-[var(--ls-t4)]">En Productos</span>
            </Fila>
          </Seccion>
          <Nota>Los datos se guardan 2 años, lo mismo que Amazon deja leer hacia atrás.</Nota>
        </div>
      )}
    </PanelLateral>
  )
}

const CAMPO = 'h-10 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 text-[13px] text-[var(--ls-t1)] outline-none focus:border-[#F26212] disabled:opacity-40'

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">{titulo}</div>
      <div className="rounded-[14px] border border-[var(--ls-linea)]">{children}</div>
    </div>
  )
}

function Fila({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--ls-linea)] px-4 py-3 last:border-0">
      <div className="min-w-0">
        <div className="flex items-center gap-[6px] text-[13px] text-[var(--ls-t1)]">
          {etiqueta}
          {ayuda && (
            <span title={ayuda} className="text-[var(--ls-t4)]">
              <Info className="h-[13px] w-[13px]" />
            </span>
          )}
        </div>
        {ayuda && <div className="mt-[2px] text-[11.5px] leading-snug text-[var(--ls-t4)]">{ayuda}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Casilla({ valor, onCambio }: { valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={valor} onClick={() => onCambio(!valor)} className={`relative h-[22px] w-[40px] rounded-full transition-colors ${valor ? 'bg-[#F26212]' : 'bg-[var(--ls-sup2)] ring-1 ring-[var(--ls-linea)]'}`}>
      <span className={`absolute top-[3px] h-[16px] w-[16px] rounded-full bg-white shadow transition-[left] ${valor ? 'left-[21px]' : 'left-[3px]'}`} />
    </button>
  )
}

/** Un importe en euros que deja escribir la coma (guarda el texto y pasa el número) */
function Dinero({ valor, onCambio, desactivado }: { valor: number | null; onCambio: (v: number | null) => void; desactivado?: boolean }) {
  const aTexto = (v: number | null) => (v == null ? '' : String(v).replace('.', ','))
  const [texto, setTexto] = useState(aTexto(valor))
  const [foco, setFoco] = useState(false)
  useEffect(() => {
    if (!foco) setTexto(aTexto(valor))
  }, [valor, foco])
  return (
    <div className="flex items-center gap-2">
      <span className="text-[12.5px] text-[var(--ls-t3)]">€</span>
      <input
        disabled={desactivado}
        value={texto}
        inputMode="decimal"
        placeholder="0,00"
        onFocus={() => setFoco(true)}
        onBlur={() => setFoco(false)}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.,]/g, '')
          setTexto(t)
          const limpio = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
          const n = limpio === '' ? null : Number(limpio)
          onCambio(n == null || Number.isFinite(n) ? n : null)
        }}
        className={`${CAMPO} w-[120px] text-right`}
      />
    </div>
  )
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 rounded-[12px] bg-[var(--ls-sup2)] px-4 py-3 text-[12px] leading-relaxed text-[var(--ls-t3)]">{children}</p>
}

/* ------------------------------------------------------------------ */
/* Lotes de COGS (FIFO)                                                */
/* ------------------------------------------------------------------ */

interface Lote {
  id: string
  sku: string
  fecha: string
  unidades: number
  coste: number
  nota: string | null
}

/** Los lotes de compra de cada SKU: el coste de lo vendido sale del lote más antiguo que quede (FIFO). Sin lotes, el COGS fijo de la ficha */
function LotesDeCoste({ cuenta }: { cuenta: string }) {
  const [lotes, setLotes] = useState<Lote[] | null>(null)
  const [nuevo, setNuevo] = useState({ sku: '', fecha: new Date().toISOString().slice(0, 10), unidades: '', coste: '' })
  const [aviso, setAviso] = useState<string | null>(null)
  const [buscar, setBuscar] = useState('')
  const fichero = useRef<HTMLInputElement>(null)
  const cargar = useCallback(() => {
    pedir<{ lotes: Lote[] }>(`/api/ventas?que=lotes&cuenta=${cuenta}`)
      .then((r) => setLotes(r.lotes))
      .catch((e) => setAviso(e instanceof Error ? e.message : String(e)))
  }, [cuenta])
  useEffect(() => cargar(), [cargar])
  const num = (t: string) => Number(t.replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
  const guardar = async (lista: Array<{ sku: string; fecha: string; unidades: number; coste: number }>) => {
    try {
      const r = await enviar<{ guardados: number }>({ accion: 'lotes', cuenta, lotes: lista })
      setAviso(`${r.guardados} ${r.guardados === 1 ? 'lote guardado' : 'lotes guardados'}.`)
      cargar()
      return true
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e))
      return false
    }
  }
  const importar = async (f: File) => {
    const lineas = (await f.text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
    const sep = (lineas[0] ?? '').includes(';') ? ';' : ','
    const lista = lineas
      .map((l) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, '')))
      .filter((c) => !/^sku$/i.test(c[0] ?? ''))
      .map((c) => {
        const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(c[1] ?? '')
        return { sku: c[0] ?? '', fecha: m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (c[1] ?? ''), unidades: Math.round(num(c[2] ?? '')), coste: num(c[3] ?? '') }
      })
    if (fichero.current) fichero.current.value = ''
    await guardar(lista)
  }
  const visibles = (lotes ?? []).filter((l) => !buscar.trim() || l.sku.toLowerCase().includes(buscar.trim().toLowerCase()))
  return (
    <Seccion titulo="Lotes de COGS (FIFO)">
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[12px] leading-snug text-[var(--ls-t4)]">Cada compra de un SKU con su fecha, unidades y coste por unidad. Lo vendido gasta primero el lote más antiguo. Los SKU sin lotes usan el COGS de la ficha. CSV: «sku;fecha;unidades;coste».</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_0.7fr_0.8fr_auto]">
          <input value={nuevo.sku} onChange={(e) => setNuevo({ ...nuevo, sku: e.target.value })} placeholder="SKU" className={`${CAMPO} col-span-2 text-[16px] sm:col-span-1 sm:text-[13px]`} />
          <input type="date" value={nuevo.fecha} onChange={(e) => setNuevo({ ...nuevo, fecha: e.target.value })} className={`${CAMPO} text-[16px] sm:text-[13px]`} />
          <input value={nuevo.unidades} onChange={(e) => setNuevo({ ...nuevo, unidades: e.target.value })} placeholder="Uds." inputMode="numeric" className={`${CAMPO} text-right text-[16px] sm:text-[13px]`} />
          <input value={nuevo.coste} onChange={(e) => setNuevo({ ...nuevo, coste: e.target.value })} placeholder="€/ud." inputMode="decimal" className={`${CAMPO} text-right text-[16px] sm:text-[13px]`} />
          <button
            type="button"
            onClick={async () => {
              if (await guardar([{ sku: nuevo.sku.trim(), fecha: nuevo.fecha, unidades: Math.round(num(nuevo.unidades)), coste: num(nuevo.coste) }])) setNuevo({ ...nuevo, sku: '', unidades: '', coste: '' })
            }}
            className="h-10 rounded-[10px] px-4 text-[12.5px] font-semibold text-[#141414]"
            style={{ background: 'linear-gradient(135deg,#F26212,#FF8A3D)' }}
          >
            Añadir
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => fichero.current?.click()} className="inline-flex items-center gap-2 text-[12.5px] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
            <Upload className="h-[14px] w-[14px]" /> Importar CSV
          </button>
          <input ref={fichero} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
          {(lotes?.length ?? 0) > 8 && <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar SKU" className={`${CAMPO} ml-auto w-[160px] text-[16px] sm:text-[13px]`} />}
        </div>
        {aviso && <p className="text-[12px] text-[var(--ls-t3)]">{aviso}</p>}
        {lotes && lotes.length > 0 && (
          <div className="max-h-[260px] overflow-y-auto rounded-[10px] border border-[var(--ls-linea)]">
            {visibles.slice(0, 300).map((l) => (
              <div key={l.id} className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-2 text-[12.5px] last:border-0">
                <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]" title={l.sku}>
                  {l.sku}
                </span>
                <span className="tabular-nums text-[var(--ls-t3)]">{fechaCorta(l.fecha)}</span>
                <span className="w-[52px] text-right tabular-nums text-[var(--ls-t2)]">{l.unidades} ud.</span>
                <span className="w-[72px] text-right tabular-nums text-[var(--ls-t1)]">{euros(l.coste)}</span>
                <button
                  type="button"
                  aria-label={`Borrar el lote de ${l.sku}`}
                  onClick={async () => {
                    if (!window.confirm(`¿Borrar el lote de ${l.sku} del ${fechaCorta(l.fecha)}?`)) return
                    await enviar({ accion: 'lote-borrar', cuenta, id: l.id }).catch((e) => setAviso(String(e)))
                    cargar()
                  }}
                  className="rounded-[6px] p-1 text-[var(--ls-t4)] hover:text-[#F87171]"
                >
                  <Trash2 className="h-[13px] w-[13px]" />
                </button>
              </div>
            ))}
          </div>
        )}
        {lotes && lotes.length === 0 && <p className="text-[12px] text-[var(--ls-t4)]">Sin lotes: el COGS sale del de cada ficha (Productos).</p>}
      </div>
    </Seccion>
  )
}

/* ------------------------------------------------------------------ */
/* Historial de costes (por fechas, como el de Sellerboard)            */
/* ------------------------------------------------------------------ */

interface CambioDeCoste {
  id: string
  sku: string
  desde: string | null
  coste: number
  nota: string | null
}

/** Desde qué día vale cada coste de cada SKU. Manda sobre el COGS de la ficha (los lotes FIFO, sobre los dos). Migración 392 */
function HistorialDeCostes({ cuenta }: { cuenta: string }) {
  const [cambios, setCambios] = useState<CambioDeCoste[] | null>(null)
  const [nuevo, setNuevo] = useState({ sku: '', desde: new Date().toISOString().slice(0, 10), coste: '' })
  const [aviso, setAviso] = useState<string | null>(null)
  const [buscar, setBuscar] = useState('')
  const fichero = useRef<HTMLInputElement>(null)
  const cargar = useCallback(() => {
    pedir<{ historial: CambioDeCoste[] }>(`/api/ventas?que=historial-costes&cuenta=${cuenta}`)
      .then((r) => setCambios(r.historial))
      .catch((e) => setAviso(e instanceof Error ? e.message : String(e)))
  }, [cuenta])
  useEffect(() => cargar(), [cargar])
  const num = (t: string) => Number(t.replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
  const guardar = async (lista: Array<{ sku: string; desde: string | null; coste: number }>) => {
    try {
      const r = await enviar<{ guardados: number }>({ accion: 'historial-costes', cuenta, cambios: lista })
      setAviso(`${r.guardados} ${r.guardados === 1 ? 'coste guardado' : 'costes guardados'}.`)
      cargar()
      return true
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e))
      return false
    }
  }
  const importar = async (f: File) => {
    const lineas = (await f.text()).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
    const sep = (lineas[0] ?? '').includes(';') ? ';' : ','
    const lista = lineas
      .map((l) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, '')))
      .filter((c) => !/^sku$/i.test(c[0] ?? ''))
      .map((c) => {
        const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(c[1] ?? '')
        const desde = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (c[1] ?? '').trim()
        return { sku: c[0] ?? '', desde: desde && !/^(siempre|-|—)$/i.test(desde) ? desde : null, coste: num(c[2] ?? '') }
      })
    if (fichero.current) fichero.current.value = ''
    await guardar(lista)
  }
  const visibles = (cambios ?? []).filter((l) => !buscar.trim() || l.sku.toLowerCase().includes(buscar.trim().toLowerCase()))
  return (
    <Seccion titulo="Historial de costes">
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[12px] leading-snug text-[var(--ls-t4)]">
          Desde qué día cuesta cada SKU lo que cuesta, como el historial de Sellerboard: cada venta toma el coste de su día. Sin fecha = desde siempre (lo de antes del primer cambio). Manda sobre el COGS de la ficha; si cambias el de la ficha, vale desde hoy. CSV: «sku;desde;coste».
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_0.8fr_auto]">
          <input value={nuevo.sku} onChange={(e) => setNuevo({ ...nuevo, sku: e.target.value })} placeholder="SKU" className={`${CAMPO} col-span-2 text-[16px] sm:col-span-1 sm:text-[13px]`} />
          <input type="date" value={nuevo.desde} onChange={(e) => setNuevo({ ...nuevo, desde: e.target.value })} title="Vacío = desde siempre" className={`${CAMPO} text-[16px] sm:text-[13px]`} />
          <input value={nuevo.coste} onChange={(e) => setNuevo({ ...nuevo, coste: e.target.value })} placeholder="€/ud." inputMode="decimal" className={`${CAMPO} text-right text-[16px] sm:text-[13px]`} />
          <button
            type="button"
            onClick={async () => {
              if (await guardar([{ sku: nuevo.sku.trim(), desde: nuevo.desde || null, coste: num(nuevo.coste) }])) setNuevo({ ...nuevo, sku: '', coste: '' })
            }}
            className="h-10 rounded-[10px] px-4 text-[12.5px] font-semibold text-[#141414]"
            style={{ background: 'linear-gradient(135deg,#F26212,#FF8A3D)' }}
          >
            Añadir
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => fichero.current?.click()} className="inline-flex items-center gap-2 text-[12.5px] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
            <Upload className="h-[14px] w-[14px]" /> Importar CSV
          </button>
          <input ref={fichero} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
          {(cambios?.length ?? 0) > 8 && <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar SKU" className={`${CAMPO} ml-auto w-[160px] text-[16px] sm:text-[13px]`} />}
        </div>
        {aviso && <p className="text-[12px] text-[var(--ls-t3)]">{aviso}</p>}
        {cambios && cambios.length > 0 && (
          <div className="max-h-[260px] overflow-y-auto rounded-[10px] border border-[var(--ls-linea)]">
            {visibles.slice(0, 300).map((l) => (
              <div key={l.id} className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-2 text-[12.5px] last:border-0">
                <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]" title={l.nota ? `${l.sku} · ${l.nota}` : l.sku}>
                  {l.sku}
                </span>
                <span className="tabular-nums text-[var(--ls-t3)]">{l.desde ? `desde ${fechaCorta(l.desde)}` : 'desde siempre'}</span>
                <span className="w-[72px] text-right tabular-nums text-[var(--ls-t1)]">{euros(l.coste)}</span>
                <button
                  type="button"
                  aria-label={`Borrar el coste de ${l.sku}`}
                  onClick={async () => {
                    if (!window.confirm(`¿Borrar el coste de ${l.sku} ${l.desde ? `desde el ${fechaCorta(l.desde)}` : 'de siempre'}?`)) return
                    await enviar({ accion: 'historial-costes-borrar', cuenta, id: l.id }).catch((e) => setAviso(String(e)))
                    cargar()
                  }}
                  className="rounded-[6px] p-1 text-[var(--ls-t4)] hover:text-[#F87171]"
                >
                  <Trash2 className="h-[13px] w-[13px]" />
                </button>
              </div>
            ))}
          </div>
        )}
        {cambios && cambios.length === 0 && <p className="text-[12px] text-[var(--ls-t4)]">Sin historial: cada venta usa el COGS de su ficha, sea del mes que sea.</p>}
      </div>
    </Seccion>
  )
}

/* ------------------------------------------------------------------ */
/* COGS automático por reglas (ShoesF, migración 372)                  */
/* ------------------------------------------------------------------ */

const ORIGENES: Array<[keyof PasadaCostes['porOrigen'], string]> = [
  ['exacto', 'PVP exacto en la tabla'],
  ['cercano', 'escalón cercano'],
  ['marca', '% de la marca'],
  ['general', '% general (marca sin tabla)'],
  ['excepcion', 'excepción'],
]

/**
 * El COGS que sale de unas reglas: el PVP de la tienda PrestaShop del cliente + la marca → el coste (lib/ventas/costes-reglas.ts). Se sube el Excel de
 * reglas, se prueba sin guardar (con CSV de todo), se aplica y se enciende para que se recalcule solo cada 6 horas con los productos nuevos.
 */
function CostesPorReglas({ cuenta }: { cuenta: string }) {
  const [estado, setEstado] = useState<EstadoCostesReglas | null>(null)
  const [pasada, setPasada] = useState<PasadaCostes | null>(null)
  const [filas, setFilas] = useState<FilaCalculo[] | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const fichero = useRef<HTMLInputElement>(null)
  const cargar = useCallback(() => {
    pedir<EstadoCostesReglas>(`/api/ventas?que=costes-reglas&cuenta=${cuenta}`)
      .then((e) => {
        setEstado(e)
        setPasada((p) => p ?? e.ultimaPasada)
      })
      .catch((e) => setAviso(e instanceof Error ? e.message : String(e)))
  }, [cuenta])
  useEffect(() => cargar(), [cargar])

  const hacer = async (que: string, fn: () => Promise<void>) => {
    setOcupado(que)
    setAviso(null)
    try {
      await fn()
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado(null)
    }
  }
  const subir = (f: File) =>
    hacer('subir', async () => {
      const XLSX = await import('xlsx')
      const libro = XLSX.read(await f.arrayBuffer())
      const hojas = Object.fromEntries(libro.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(libro.Sheets[n], { header: 1, raw: true, blankrows: false })]))
      if (fichero.current) fichero.current.value = ''
      const r = await enviar<{ avisos: string[]; estado: EstadoCostesReglas }>({ accion: 'costes-reglas', cuenta, hojas, fichero: f.name })
      setEstado(r.estado)
      setPasada(null)
      setFilas(null)
      setAviso(['Reglas guardadas. Pruébalas antes de aplicarlas.', ...r.avisos].join(' '))
    })
  const probar = () =>
    hacer('probar', async () => {
      const r = await enviar<{ pasada: PasadaCostes; filas: FilaCalculo[] }>({ accion: 'costes-reglas-probar', cuenta })
      setPasada(r.pasada)
      setFilas(r.filas)
    })
  const aplicar = () =>
    hacer('aplicar', async () => {
      if (!window.confirm('¿Escribir los costes que cambian? Es el COGS que usan el tablero, Productos, el P&L y la Buy Box.')) return
      const r = await enviar<{ pasada: PasadaCostes }>({ accion: 'costes-reglas-aplicar', cuenta })
      setPasada(r.pasada)
      setFilas(null)
      cargar()
    })
  const encender = (activo: boolean) =>
    hacer('activo', async () => {
      if (activo && !window.confirm('Al encenderlo se escriben ya los costes que cambian y después se recalculan solos cada 6 horas. ¿Seguir?')) return
      const r = await enviar<{ pasada: PasadaCostes | null; estado: EstadoCostesReglas }>({ accion: 'costes-reglas-activo', cuenta, activo })
      setEstado(r.estado)
      if (r.pasada) {
        setPasada(r.pasada)
        setFilas(null)
      }
    })
  const csv = () => {
    if (!filas) return
    const celda = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v ?? '').replace(/"/g, '""')}"`)
    const texto = ['sku;marca;pvp;coste actual;coste por reglas;origen;detalle;qué pasa', ...filas.map((f) => f.map(celda).join(';'))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8' }))
    a.download = `cogs-por-reglas-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const r = estado?.reglas
  const pct = (x: number) => `${(x * 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`
  const boton = 'inline-flex h-9 items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] px-3 text-[12.5px] text-[var(--ls-t2)] hover:text-[var(--ls-t1)] disabled:opacity-40'
  return (
    <Seccion titulo="COGS automático por reglas">
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[12px] leading-snug text-[var(--ls-t4)]">
          El coste de cada SKU sale del PVP de la tienda PrestaShop del cliente (precio con IVA, sin rebajas) y de su marca, con las reglas del Excel: escalones
          por marca, alias, % por marca, excepciones y parámetros. Los productos que la tienda ya no tiene conservan su coste; un coste cambiado a mano después de
          subir las reglas se respeta.
        </p>
        {estado && !estado.tabla && <Nota>Falta lanzar la migración 372 (COGS por reglas) en Supabase.</Nota>}
        {estado?.tabla && (
          <>
            {r ? (
              <div className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] leading-relaxed text-[var(--ls-t3)]">
                <span className="text-[var(--ls-t1)]">{r.fichero ?? 'Reglas'}</span> · subidas el {fechaCorta(r.subidas.slice(0, 10))}
                <br />
                {r.marcasConTabla} marcas con tabla · {r.escalones} escalones · {r.alias} alias · {r.porcentajes} % por marca · {r.excepciones} excepciones · general {pct(r.general)} · escalón cercano a ±{String(r.distancia).replace('.', ',')} €
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ls-t3)]">Sin reglas todavía.</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={Boolean(ocupado)} onClick={() => fichero.current?.click()} className={boton}>
                {ocupado === 'subir' ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : <Upload className="h-[14px] w-[14px]" />} {r ? 'Subir otro Excel' : 'Subir el Excel de reglas'}
              </button>
              <input ref={fichero} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} />
              {r && (
                <>
                  <button type="button" disabled={Boolean(ocupado)} onClick={probar} className={boton}>
                    {ocupado === 'probar' ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : <FlaskConical className="h-[14px] w-[14px]" />} Probar sin guardar
                  </button>
                  <button type="button" disabled={Boolean(ocupado)} onClick={aplicar} className={boton}>
                    {ocupado === 'aplicar' && <Loader2 className="h-[14px] w-[14px] animate-spin" />} Aplicar ahora
                  </button>
                  {filas && (
                    <button type="button" onClick={csv} className={boton}>
                      <Download className="h-[14px] w-[14px]" /> CSV ({filas.length.toLocaleString('es-ES')})
                    </button>
                  )}
                </>
              )}
            </div>
            {r && (
              <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--ls-linea)] px-3 py-2">
                <div className="text-[12.5px] text-[var(--ls-t1)]">
                  Recalcular solo cada {estado.cadaHoras} horas
                  <div className="text-[11.5px] text-[var(--ls-t4)]">Así los productos nuevos que sube el integrador tienen coste sin tocar nada.</div>
                </div>
                {ocupado === 'activo' ? <Loader2 className="h-[16px] w-[16px] animate-spin text-[var(--ls-t3)]" /> : <Casilla valor={estado.activo} onCambio={encender} />}
              </div>
            )}
            {pasada && <ResultadoCostes p={pasada} />}
          </>
        )}
        {aviso && <p className="text-[12px] text-[var(--ls-t3)]">{aviso}</p>}
      </div>
    </Seccion>
  )
}

/* ------------------------------------------------------------------ */
/* COGS desde el fichero del ERP (Shoplamp, migración 382)             */
/* ------------------------------------------------------------------ */

/**
 * El COGS que sale del coste por unidad del fichero que el cliente manda cada día para el stock («Coste Med.Pond.» en Shoplamp), cruzado como el stock y
 * multiplicado por las unidades del pack que diga el título (lib/ventas/costes-erp.ts). Solo se enseña en las cuentas con perfil de stock.
 */
function CostesDelErp({ cuenta }: { cuenta: string }) {
  const [estado, setEstado] = useState<EstadoCostesErp | null>(null)
  const [pasada, setPasada] = useState<PasadaCostesErp | null>(null)
  const [filas, setFilas] = useState<FilaCosteErp[] | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const cargar = useCallback(() => {
    pedir<EstadoCostesErp>(`/api/ventas?que=costes-erp&cuenta=${cuenta}`)
      .then((e) => {
        setEstado(e)
        setPasada((p) => p ?? e.ultimaPasada)
      })
      .catch((e) => setAviso(e instanceof Error ? e.message : String(e)))
  }, [cuenta])
  useEffect(() => cargar(), [cargar])

  const hacer = async (que: string, fn: () => Promise<void>) => {
    setOcupado(que)
    setAviso(null)
    try {
      await fn()
    } catch (e) {
      setAviso(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado(null)
    }
  }
  const probar = () =>
    hacer('probar', async () => {
      const r = await enviar<{ pasada: PasadaCostesErp; filas: FilaCosteErp[] }>({ accion: 'costes-erp-probar', cuenta })
      setPasada(r.pasada)
      setFilas(r.filas)
    })
  const aplicar = () =>
    hacer('aplicar', async () => {
      if (!window.confirm('¿Escribir los costes que cambian? Es el COGS que usan el tablero, Productos, el P&L y la Buy Box.')) return
      const r = await enviar<{ pasada: PasadaCostesErp }>({ accion: 'costes-erp-aplicar', cuenta })
      setPasada(r.pasada)
      setFilas(null)
      cargar()
    })
  const encender = (activo: boolean) =>
    hacer('activo', async () => {
      if (activo && !window.confirm('Al encenderlo se escriben ya los costes que cambian y después se recalculan solos cada 6 horas con el último fichero. ¿Seguir?')) return
      const r = await enviar<{ pasada: PasadaCostesErp | null; estado: EstadoCostesErp }>({ accion: 'costes-erp-activo', cuenta, activo })
      setEstado(r.estado)
      if (r.pasada) {
        setPasada(r.pasada)
        setFilas(null)
      }
    })
  const csv = () => {
    if (!filas) return
    const celda = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : `"${String(v ?? '').replace(/"/g, '""')}"`)
    const texto = ['sku;artículo del ERP;título;coste unidad ERP;unidades;coste actual;coste nuevo;qué pasa;motivo', ...filas.map((f) => f.map(celda).join(';'))].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + texto], { type: 'text/csv;charset=utf-8' }))
    a.download = `cogs-del-erp-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!estado?.perfil) return null
  const boton = 'inline-flex h-9 items-center gap-2 rounded-[10px] border border-[var(--ls-linea)] px-3 text-[12.5px] text-[var(--ls-t2)] hover:text-[var(--ls-t1)] disabled:opacity-40'
  return (
    <Seccion titulo="COGS desde el fichero del ERP">
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[12px] leading-snug text-[var(--ls-t4)]">
          El coste por unidad sale del fichero que el cliente manda para el stock (perfil «{estado.perfil.nombre}», columna «Coste Med.Pond.»), cruzado con el
          diccionario igual que el stock. Si el título del producto dice que es un pack («Pack 25x», «Lote de 5», «10 unidades»…), el coste se multiplica por
          esas unidades; si así costaría más que su precio de venta, no se toca y queda para revisar. Los SKU que no casan conservan su coste, y un coste cambiado
          a mano después de encenderlo se respeta.
        </p>
        {!estado.tabla && <Nota>Falta lanzar la migración 382 (COGS desde el fichero del ERP) en Supabase. Probar funciona igual.</Nota>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={Boolean(ocupado)} onClick={probar} className={boton}>
            {ocupado === 'probar' ? <Loader2 className="h-[14px] w-[14px] animate-spin" /> : <FlaskConical className="h-[14px] w-[14px]" />} Probar sin guardar
          </button>
          {estado.tabla && (
            <button type="button" disabled={Boolean(ocupado)} onClick={aplicar} className={boton}>
              {ocupado === 'aplicar' && <Loader2 className="h-[14px] w-[14px] animate-spin" />} Aplicar ahora
            </button>
          )}
          {filas && (
            <button type="button" onClick={csv} className={boton}>
              <Download className="h-[14px] w-[14px]" /> CSV ({filas.length.toLocaleString('es-ES')})
            </button>
          )}
        </div>
        {estado.tabla && (
          <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--ls-linea)] px-3 py-2">
            <div className="text-[12.5px] text-[var(--ls-t1)]">
              Recalcular solo cada {estado.cadaHoras} horas
              <div className="text-[11.5px] text-[var(--ls-t4)]">
                Con el último fichero del cliente: los productos nuevos y los cambios de coste del ERP entran sin tocar nada.
                {estado.desde && <> Encendido desde el {fechaCorta(estado.desde.slice(0, 10))}.</>}
              </div>
            </div>
            {ocupado === 'activo' ? <Loader2 className="h-[16px] w-[16px] animate-spin text-[var(--ls-t3)]" /> : <Casilla valor={estado.activo} onCambio={encender} />}
          </div>
        )}
        {pasada && <ResultadoCostesErp p={pasada} />}
        {aviso && <p className="text-[12px] text-[var(--ls-t3)]">{aviso}</p>}
      </div>
    </Seccion>
  )
}

function ResultadoCostesErp({ p }: { p: PasadaCostesErp }) {
  const n = (x: number) => x.toLocaleString('es-ES')
  const dato = (valor: number, texto: string, fuerte = false) => (
    <div className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2">
      <div className={`text-[15px] font-semibold tabular-nums ${fuerte ? 'text-[#F26212]' : 'text-[var(--ls-t1)]'}`}>{n(valor)}</div>
      <div className="text-[11px] leading-tight text-[var(--ls-t4)]">{texto}</div>
    </div>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11.5px] text-[var(--ls-t4)]">
        {p.aplicada ? 'Última pasada aplicada' : 'Prueba sin guardar'} · {new Date(p.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        {p.fichero && (
          <>
            {' '}
            · {p.fichero}
            {p.ficheroDe && ` del ${new Date(p.ficheroDe).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
          </>
        )}
      </div>
      {p.error ? (
        <p className="rounded-[10px] border border-[#F87171]/40 px-3 py-2 text-[12px] text-[#F87171]">{p.error}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {dato(p.cambian, p.aplicada ? 'cambiados' : 'cambiarían', true)}
            {dato(p.nuevos, 'nuevos', true)}
            {dato(p.iguales, 'ya estaban bien')}
            {dato(p.revisar.length, 'para revisar')}
            {dato(p.aMano, 'puestos a mano')}
            {dato(p.packs, 'packs (× unidades)')}
          </div>
          <div className="text-[11.5px] leading-relaxed text-[var(--ls-t4)]">
            {n(p.casados)} de {n(p.skus)} SKU del catálogo casan con un artículo del fichero{p.porSku > 0 && <> ({n(p.porSku)} por tener de SKU la referencia)</>}.
            {p.sinCruce > 0 && <> {n(p.sinCruce)} no casan y conservan su coste.</>}
            {p.sinCosteErp > 0 && <> {n(p.sinCosteErp)} tienen coste 0 en el ERP y conservan el suyo.</>}
          </div>
          {p.revisar.length > 0 && (
            <div className="rounded-[10px] border border-[#F26212]/40 px-3 py-2 text-[12px] leading-relaxed text-[var(--ls-t2)]">
              <div className="mb-1 text-[var(--ls-t1)]">Para revisar (no se tocan; ponles el coste a mano en Productos):</div>
              {p.revisar.map((r) => (
                <div key={r.sku}>
                  <span className="text-[var(--ls-t1)]">{r.sku}</span> · {r.motivo}
                </div>
              ))}
            </div>
          )}
          {p.ejemplos.length > 0 && (
            <div className="max-h-[260px] overflow-y-auto rounded-[10px] border border-[var(--ls-linea)]">
              {p.ejemplos.slice(0, 60).map((e) => (
                <div key={e.sku} className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-[7px] text-[12px] last:border-0" title={e.titulo}>
                  <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]">
                    {e.sku} <span className="text-[var(--ls-t4)]">· {e.titulo}</span>
                  </span>
                  {e.unidades > 1 && <span className="rounded-full bg-[#F26212]/15 px-2 py-[1px] text-[11px] tabular-nums text-[#F26212]">×{e.unidades}</span>}
                  <span className="tabular-nums text-[var(--ls-t4)]">{e.antes == null ? 'sin coste' : euros(e.antes)}</span>
                  <span className="text-[var(--ls-t4)]">→</span>
                  <span className="w-[64px] text-right tabular-nums text-[var(--ls-t1)]">{euros(e.ahora)}</span>
                </div>
              ))}
            </div>
          )}
          {p.avisos.length > 0 && <div className="text-[11px] leading-snug text-[var(--ls-t4)]">{p.avisos.join(' ')}</div>}
        </>
      )}
    </div>
  )
}

function ResultadoCostes({ p }: { p: PasadaCostes }) {
  const n = (x: number) => x.toLocaleString('es-ES')
  const dato = (valor: number, texto: string, fuerte = false) => (
    <div className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2">
      <div className={`text-[15px] font-semibold tabular-nums ${fuerte ? 'text-[#F26212]' : 'text-[var(--ls-t1)]'}`}>{n(valor)}</div>
      <div className="text-[11px] leading-tight text-[var(--ls-t4)]">{texto}</div>
    </div>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[11.5px] text-[var(--ls-t4)]">
        {p.aplicada ? 'Última pasada aplicada' : 'Prueba sin guardar'} · {new Date(p.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
      </div>
      {p.error ? (
        <p className="rounded-[10px] border border-[#F87171]/40 px-3 py-2 text-[12px] text-[#F87171]">{p.error}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {dato(p.cambian, p.aplicada ? 'cambiados' : 'cambiarían', true)}
            {dato(p.nuevos, 'nuevos', true)}
            {dato(p.iguales, 'ya estaban bien')}
            {dato(p.aMano, 'puestos a mano')}
            {dato(p.sinTienda, 'no están en la tienda')}
            {dato(p.sinCodigo, 'sin código')}
          </div>
          <div className="text-[11.5px] leading-relaxed text-[var(--ls-t4)]">
            {n(p.enTienda)} de {n(p.skus)} SKU calculados:{' '}
            {ORIGENES.filter(([k]) => p.porOrigen[k])
              .map(([k, t]) => `${n(p.porOrigen[k] ?? 0)} ${t}`)
              .join(' · ')}
            {p.marcasSinTabla.length > 0 && <> · al % general: {p.marcasSinTabla.map(([m, c]) => `${m} (${c})`).join(', ')}</>}
          </div>
          {p.ejemplos.length > 0 && (
            <div className="max-h-[240px] overflow-y-auto rounded-[10px] border border-[var(--ls-linea)]">
              {p.ejemplos.slice(0, 40).map((e) => (
                <div key={e.sku} className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-[7px] text-[12px] last:border-0" title={e.detalle}>
                  <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]">
                    {e.sku} <span className="text-[var(--ls-t4)]">· {e.marca} · PVP {euros(e.pvp)}</span>
                  </span>
                  <span className="tabular-nums text-[var(--ls-t4)]">{e.antes == null ? 'sin coste' : euros(e.antes)}</span>
                  <span className="text-[var(--ls-t4)]">→</span>
                  <span className="w-[64px] text-right tabular-nums text-[var(--ls-t1)]">{euros(e.ahora)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

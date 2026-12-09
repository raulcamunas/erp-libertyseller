'use client'

import { useState, type ReactNode } from 'react'
import { Clock, FlaskConical, Info, Radar, Rocket, Save, ShieldAlert, ShieldCheck, Truck, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { Boton } from '@/components/ui-ls/Boton'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import type { ConfigUI, CuentaBB } from '@/lib/buybox/tipos-ui'
import { marketplaceById } from '@/lib/types/amazon'
import { bandera, Interruptor, nombrePais, Seccion } from './piezas'

export function PestanaAjustes({ cliente, cuentas, alGuardar }: { cliente: string; cuentas: CuentaBB[]; alGuardar: () => void }) {
  return (
    <div className="min-w-0 space-y-6">
      {cuentas.map((c) => <AjustesCuenta key={c.connectionId} cliente={cliente} cuenta={c} alGuardar={alGuardar} unica={cuentas.length === 1} />)}
    </div>
  )
}

function AjustesCuenta({ cliente, cuenta, alGuardar, unica }: { cliente: string; cuenta: CuentaBB; alGuardar: () => void; unica: boolean }) {
  const [c, setC] = useState<ConfigUI>({ ...cuenta.config, mercados: cuenta.config.mercados.length ? cuenta.config.mercados : cuenta.mercados })
  const [guardando, setGuardando] = useState(false)
  const [cambiado, setCambiado] = useState(false)
  const pon = <K extends keyof ConfigUI>(k: K, v: ConfigUI[K]) => { setC((x) => ({ ...x, [k]: v })); setCambiado(true) }

  async function guardar(extra?: Partial<ConfigUI>) {
    setGuardando(true)
    try {
      const cambios = { ...c, ...extra }
      const r = await fetch('/api/buybox/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cliente, connectionId: cuenta.connectionId, cambios }) })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      toast.success('Ajustes guardados')
      setCambiado(false)
      alGuardar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido guardar')
    } finally {
      setGuardando(false)
    }
  }

  const n = (k: keyof ConfigUI) => (v: string) => pon(k, (v === '' ? (k === 'envioFbm' || k === 'margenMinEur' || k === 'costeLlevarFba' ? null : 0) : Number(v.replace(',', '.'))) as never)

  return (
    <div className="min-w-0 space-y-4">
      {!unica && <h2 className="text-[16px] font-semibold text-[var(--ls-t1)]">{cuenta.nombre}</h2>}

      {/* ---------------- encender ---------------- */}
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-4 rounded-[14px] border p-4 shadow-[var(--ls-sombra-1)]" style={{ borderColor: c.vigilar ? 'color-mix(in srgb, var(--ls-mod-marketing) 45%, transparent)' : 'var(--ls-linea)', background: 'var(--ls-sup)' }}>
          <Radar className="mt-1 h-5 w-5 shrink-0 text-[var(--ls-mod-marketing)]" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[var(--ls-t1)]">Vigilar la Buy Box de esta cuenta</p>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">Lee cada pocos minutos quién tiene la Buy Box de los productos con stock de los países elegidos. Leer no cambia ningún precio: solo se mueven los productos con el dinámico encendido.</p>
          </div>
          <Interruptor valor={c.vigilar} etiqueta="Vigilar" onCambio={(v) => { pon('vigilar', v); void guardar({ vigilar: v }) }} />
        </div>
        <div className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4 shadow-[var(--ls-sombra-1)]">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ls-t1)]">{c.modo === 'activo' ? <Zap className="h-4 w-4 text-[var(--ls-mod-marketing)]" /> : <FlaskConical className="h-4 w-4 text-[var(--ls-e-ambar)]" />}Qué hace el motor</p>
          <div className="mt-2">
            <Segmentado etiqueta="Modo" tamano="sm" valor={c.modo} onCambio={(v) => { pon('modo', v); void guardar({ modo: v }) }} opciones={[{ id: 'activo', texto: 'Activo: cambia precios' }, { id: 'simulacion', texto: 'Simulación: solo apunta' }]} />
          </div>
          <p className="mt-2 text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
            {c.modo === 'activo'
              ? 'En los productos con el dinámico encendido, el motor manda los precios a Amazon (con el mínimo y el máximo de Amazon puestos al suelo y al techo, como red).'
              : 'Calcula y apunta en el registro lo que haría («Simulado»), sin tocar Amazon. Útil para ver unos días cómo se movería antes de soltarlo.'}
          </p>
        </div>
      </div>

      <Seccion titulo="Países" subtitulo="Dónde se vigila y se compite. Cada país tiene su propia Buy Box, su moneda y su IVA.">
        <div className="flex flex-wrap gap-2 p-4">
          {cuenta.mercadosPosibles.filter((m) => marketplaceById(m)).map((m) => {
            const on = c.mercados.includes(m)
            return (
              <button key={m} type="button" onClick={() => pon('mercados', on ? c.mercados.filter((x) => x !== m) : [...c.mercados, m])} className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors" style={on ? { borderColor: 'var(--ls-mod-marketing)', background: 'color-mix(in srgb, var(--ls-mod-marketing) 14%, transparent)', color: 'var(--ls-t1)' } : { borderColor: 'var(--ls-linea)', color: 'var(--ls-t3)' }}>
                <span aria-hidden>{bandera(m)}</span>{nombrePais(m)}
              </button>
            )
          })}
        </div>
      </Seccion>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Seccion titulo={<span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Margen, suelo y techo</span>} subtitulo="El suelo automático es el precio al que el margen es exactamente el mínimo. Nunca se vende por debajo.">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Num t="Margen mínimo (%)" v={c.margenMinPct} on={n('margenMinPct')} ayuda={c.margenMinEur != null ? 'No cuenta mientras haya ganancia mínima en euros.' : 'Sobre el precio sin IVA. Cada producto puede tener el suyo.'} />
            <Num t="O ganancia mínima por unidad (€)" v={c.margenMinEur} on={n('margenMinEur')} ayuda="Lo que tiene que dejar cada unidad después de coste, comisiones, envío e IVA, sea cual sea el precio (p. ej. 7 €). Si la pones, manda sobre el %. Vacío = el %." vacio />
            <Num t="Techo automático (+%)" v={c.techoExtraPct} on={n('techoExtraPct')} ayuda="Sobre el mayor de: Buy Box, nuestro precio, máximo de 30 días." />
            <Num t="Envío propio por pedido FBM (€)" v={c.envioFbm} on={n('envioFbm')} ayuda="Vacío = el de «Costo de envío» del tablero de ventas, producto a producto (lo normal). Si pones un importe, manda sobre ese para todos los FBM." vacio />
            <Toggle t="Las comisiones llevan IVA" v={c.comisionesConIva} on={(v) => pon('comisionesConIva', v)} ayuda="Apagado (lo normal en una empresa con IVA): las comisiones cuentan sin IVA porque se desgrava. Enciéndelo solo si la cuenta no se lo desgrava: cuestan un IVA más." />
            <Toggle t="IVA de cada país (OSS)" v={c.ivaPorPais} on={(v) => pon('ivaPorPais', v)} ayuda="Apagado: el IVA de la cuenta del tablero de ventas." />
          </div>
        </Seccion>

        <Seccion titulo={<span className="inline-flex items-center gap-2"><Zap className="h-4 w-4" />Cómo compite</span>} subtitulo="Pasos pequeños y esperas: así no se entra en guerras de precio ni se llama la atención de Amazon.">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Num t="Bajar por debajo del rival (€)" v={c.pasoBajada} on={n('pasoBajada')} ayuda="Cuánto por debajo de la Buy Box se pone (sin FOEP)." />
            <Num t="Subida por paso (%)" v={c.pasoSubidaPct} on={n('pasoSubidaPct')} ayuda="Con la Buy Box, cuánto sube cada vez." />
            <Num t="Cambio máximo de golpe (%)" v={c.maxCambioPct} on={n('maxCambioPct')} ayuda="Una bajada mayor se hace en varios pasos." />
            <Num t="Ventaja Prime (%)" v={c.ventajaPrimePct} on={n('ventajaPrimePct')} ayuda="Si vamos con Prime y quien la tiene no, cuánto más caros podemos ir." />
            <label className="block sm:col-span-2">
              <span className="text-[12px] text-[var(--ls-t3)]">Si para ganar hay que bajar del suelo</span>
              <div className="mt-1"><Segmentado etiqueta="Si no alcanza" tamano="sm" valor={c.siNoAlcanza} onCambio={(v) => pon('siNoAlcanza', v)} opciones={[{ id: 'mantener', texto: 'Dejar el precio' }, { id: 'suelo', texto: 'Ponerse en el suelo' }]} /></div>
            </label>
            <Toggle t="No competir con Amazon" v={c.noCompetirAmazon} on={(v) => pon('noCompetirAmazon', v)} ayuda="Si Amazon vende el producto (solo se sabe con su ID de vendedor abajo)." />
          </div>
        </Seccion>
      </div>

      <Seccion titulo={<span className="inline-flex items-center gap-2"><ShieldAlert className="h-4 w-4" />Blindaje</span>} subtitulo="Frenos que paran al motor aunque las demás reglas digan que baje. Protegen de guerras de precio, de malvender las últimas unidades y de errores en cadena.">
        <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <Num t="Bajadas máximas al día" v={c.maxBajadasDia} on={n('maxBajadasDia')} ayuda="Por producto y país. Si un rival responde a cada bajada, a la sexta se para hasta mañana. Recomendado: 6." />
          <Num t="Bajada máxima en el día (%)" v={c.bajadaMaxDiaPct} on={n('bajadaMaxDiaPct')} ayuda="Sobre el precio más alto de hoy. Aunque el suelo lo permita, no baja más que esto en un día. Recomendado: 25." />
          <Num t="Stock mínimo para bajar" v={c.stockMinimo} on={n('stockMinimo')} ayuda="Con estas unidades o menos no se baja (subir sí). 0 = sin freno: el precio dinámico sigue aunque quede una unidad. De partida, 0." />
          <Num t="Precios por pasada (máx.)" v={c.maxCambiosPasada} on={n('maxCambiosPasada')} ayuda="Cuántos precios como mucho se mandan a Amazon cada minuto. Si algo va mal, el daño se queda acotado. Recomendado: 150." />
        </div>
        <p className="flex gap-2 border-t border-[var(--ls-linea)] px-4 py-3 text-[12px] leading-[1.5] text-[var(--ls-t3)]">
          <Info className="mt-[2px] h-3.5 w-3.5 shrink-0" />
          Además, siempre: nunca por debajo del suelo ni sin coste, cada precio va a Amazon con su mínimo y su máximo (si algo raro llega, Amazon lo rechaza), y si el precio cambia por fuera del motor (a mano, en Seller Central o por los precios automáticos de Amazon) o Amazon no aplica lo que mandamos, se avisa en el Registro.
        </p>
      </Seccion>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Seccion titulo={<span className="inline-flex items-center gap-2"><Rocket className="h-4 w-4" />Puesta en marcha</span>} subtitulo="Para no tener que encender el dinámico producto a producto en una cuenta nueva.">
          <div className="grid gap-4 p-4">
            <Toggle t="Encender solo el dinámico de lo que tenga coste" v={c.autoDinamico} on={(v) => pon('autoDinamico', v)} ayuda="Cada 20 minutos, lo que se vigila con stock, comisiones leídas y coste (el de Ventas › Productos, el último lote o el puesto aquí) pasa a dinámico. Lo que alguien apague a mano no se vuelve a encender. Con el modo en simulación, solo apunta." />
          </div>
        </Seccion>
        <Seccion titulo={<span className="inline-flex items-center gap-2"><Truck className="h-4 w-4" />Estudio «Mándalo a FBA»</span>} subtitulo="Lo que usa la pestaña FBA para decir qué mandar y cuánto se ganaría.">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Num t="Llevar una unidad a Amazon (€)" v={c.costeLlevarFba} on={n('costeLlevarFba')} ayuda="Transporte hasta el almacén de Amazon y preparación (etiqueta, bolsa), por unidad. Vacío = 0 (el estudio avisa de que no lo cuenta)." vacio />
            <Num t="Mandar para cuántos días de venta" v={c.coberturaFbaDias} on={n('coberturaFbaDias')} ayuda="Las unidades a mandar son lo que se vendería en estos días, sin pasar del stock del almacén. Recomendado: 45." />
          </div>
        </Seccion>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Seccion titulo={<span className="inline-flex items-center gap-2"><Clock className="h-4 w-4" />Cada cuánto</span>} subtitulo="Lo recomendado para estar encima sin gastar de más (los valores de partida).">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Num t="Leer los disputados (min)" v={c.lecturaDisputadosMin} on={n('lecturaDisputadosMin')} ayuda="Dinámicos sin la Buy Box. Recomendado: 5." />
            <Num t="Leer los ganados (min)" v={c.lecturaGanadosMin} on={n('lecturaGanadosMin')} ayuda="Dinámicos con la Buy Box. Recomendado: 15." />
            <Num t="Leer el resto (min)" v={c.lecturaRestoMin} on={n('lecturaRestoMin')} ayuda="Sin dinámico. Recomendado: 60." />
            <Num t="Sin stock (min)" v={c.lecturaSinStockMin} on={n('lecturaSinStockMin')} ayuda="Recomendado: 360 (6 h)." />
            <Num t="Espera entre cambios (min)" v={c.esperaCambioMin} on={n('esperaCambioMin')} ayuda="Amazon tarda 5–15 min en aplicar un precio. Recomendado: 10." />
            <Num t="Espera entre subidas (min)" v={c.esperaSubidaMin} on={n('esperaSubidaMin')} ayuda="Subir despacio para no perderla. Recomendado: 45." />
          </div>
          <p className="flex gap-2 border-t border-[var(--ls-linea)] px-4 py-3 text-[12px] leading-[1.5] text-[var(--ls-t3)]">
            <Info className="mt-[2px] h-3.5 w-3.5 shrink-0" />
            Amazon deja leer 20 productos cada 2 segundos por cuenta (unos 450 por pasada de un minuto, contando comisiones y escrituras) y el FOEP, una vez cada 30 s. El motor lee siempre primero los dinámicos sin la Buy Box, luego los dinámicos que la tienen, luego lo que tiene stock y por último lo agotado: si no da tiempo a todo, lo que espera es lo que no se juega dinero. Lo más rápido posible sin las notificaciones de Amazon (que necesitan una cola en AWS) son unos 2–3 minutos.
          </p>
        </Seccion>

        <Seccion titulo="Vendedores" subtitulo="Uno por línea o separados por comas: su ID de vendedor (sale en la pestaña Competencia).">
          <div className="grid gap-4 p-4">
            <Lista t="Ignorar (no se les persigue)" v={c.vendedoresIgnorados} on={(v) => pon('vendedoresIgnorados', v)} ayuda="Rivales que venden por debajo del coste, cuentas propias del cliente…" />
            <Lista t="IDs de Amazon (vende Amazon)" v={c.vendedoresAmazon} on={(v) => pon('vendedoresAmazon', v)} ayuda="Amazon no publica su ID: si lo identificas en Competencia, ponlo aquí y se respetará «No competir con Amazon»." />
          </div>
        </Seccion>
      </div>

      <div className="sticky bottom-3 z-[5] flex justify-end">
        <Boton variante="primario" icono={Save} cargando={guardando} disabled={!cambiado} onClick={() => void guardar()} className="shadow-[var(--ls-sombra-2)]">
          {cambiado ? 'Guardar los ajustes' : 'Ajustes guardados'}
        </Boton>
      </div>
    </div>
  )
}

function Num({ t, v, on, ayuda, vacio }: { t: string; v: number | null; on: (v: string) => void; ayuda?: string; vacio?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="text-[12px] text-[var(--ls-t3)]">{t}</span>
      <input value={v == null ? '' : String(v)} onChange={(e) => on(e.target.value)} inputMode="decimal" placeholder={vacio ? '—' : undefined} className="mt-1 h-9 w-full rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 text-[13px] tabular-nums text-[var(--ls-t1)]" />
      {ayuda && <span className="mt-1 block text-[11.5px] leading-[1.35] text-[var(--ls-t4)]">{ayuda}</span>}
    </label>
  )
}

function Toggle({ t, v, on, ayuda }: { t: string; v: boolean; on: (v: boolean) => void; ayuda?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-[12.5px] text-[var(--ls-t2)]">{t}</span>
        {ayuda && <span className="mt-1 block text-[11.5px] leading-[1.35] text-[var(--ls-t4)]">{ayuda}</span>}
      </span>
      <Interruptor valor={v} etiqueta={t} onCambio={on} tamano="sm" />
    </div>
  )
}

function Lista({ t, v, on, ayuda }: { t: string; v: string[]; on: (v: string[]) => void; ayuda?: string }) {
  return (
    <label className="block">
      <span className="text-[12px] text-[var(--ls-t3)]">{t}</span>
      <textarea value={v.join('\n')} onChange={(e) => on(e.target.value.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean))} rows={3} className="mt-1 w-full rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 py-1.5 font-mono text-[12px] text-[var(--ls-t1)]" />
      {ayuda && <span className="mt-1 block text-[11.5px] leading-[1.35] text-[var(--ls-t4)]">{ayuda}</span>}
    </label>
  )
}

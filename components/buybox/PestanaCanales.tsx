'use client'

import { useMemo, useState } from 'react'
import { ArrowLeftRight, Coins, Package, Truck } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import type { FilaBB } from '@/lib/buybox/tipos-ui'
import { bandera, Cifra, cx, dinero, entero, EstadoBuyBox, Pastilla, useTextoMotor } from './piezas'
import { EstudioFba } from './EstudioFba'

/**
 * FBA O FBM: al precio de ganar la Buy Box, ¿qué canal deja más por unidad? Y ¿puede ganar una oferta sin Prime? (solo si la Buy Box la tiene
 * alguien sin Prime o no hay rivales con Prime). Las tarifas FBA de lo que hoy es FBM las pide el motor «como si fuera FBA».
 */
type Filtro = 'todos' | 'mejor_fbm' | 'mejor_fba' | 'cambiar'

/** Dos vistas: el estudio «Mándalo a FBA» (qué mandar, por qué y cuánto ganarías) y la comparación por unidad de siempre */
export function PestanaCanales({ filas, cliente, cuenta }: { filas: FilaBB[]; cliente: string; cuenta: string }) {
  const [vista, setVista] = useState<'estudio' | 'comparar'>('estudio')
  return (
    <div className="min-w-0 space-y-4">
      <Segmentado etiqueta="Vista" valor={vista} onCambio={setVista} opciones={[
        { id: 'estudio', texto: 'Qué mandar a FBA', icono: Truck },
        { id: 'comparar', texto: 'Comparar FBA y FBM por unidad', icono: ArrowLeftRight },
      ]} />
      {vista === 'estudio' ? <EstudioFba cliente={cliente} cuenta={cuenta} /> : <CompararCanales filas={filas} />}
    </div>
  )
}

function CompararCanales({ filas }: { filas: FilaBB[] }) {
  const legible = useTextoMotor()
  const [filtro, setFiltro] = useState<Filtro>('cambiar')
  const [pagina, setPagina] = useState(1)
  const { evaluables, mejorFbm, mejorFba, cambiar, extra } = useMemo(() => {
    const evaluables = filas.filter((f) => f.mejorCanal != null)
    const cambiar = evaluables.filter((f) => f.mejorCanal !== (f.canal === 'FBA' ? 'FBA' : 'FBM'))
    return {
      evaluables, cambiar,
      mejorFbm: evaluables.filter((f) => f.mejorCanal === 'FBM'),
      mejorFba: evaluables.filter((f) => f.mejorCanal === 'FBA'),
      extra: cambiar.reduce((a, f) => a + Math.max(0, (f.mejorCanal === 'FBM' ? f.margenFbm ?? 0 : f.margenFba ?? 0) - (f.canal === 'FBA' ? f.margenFba ?? 0 : f.margenFbm ?? 0)), 0),
    }
  }, [filas])
  const lista = useMemo(() => {
    const base = filtro === 'mejor_fbm' ? mejorFbm : filtro === 'mejor_fba' ? mejorFba : filtro === 'cambiar' ? cambiar : evaluables
    return [...base].sort((a, b) => Math.abs((b.margenFbm ?? 0) - (b.margenFba ?? 0)) - Math.abs((a.margenFbm ?? 0) - (a.margenFba ?? 0)))
  }, [filtro, evaluables, mejorFbm, mejorFba, cambiar])
  const enPantalla = lista.slice(0, pagina * 80)

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra i={0} icono={Truck} tono="violeta" etiqueta="Dejan más con FBM" valor={entero(mejorFbm.length)} nota="Y la Buy Box se puede ganar sin Prime" />
        <Cifra i={1} icono={Package} tono="cian" etiqueta="Dejan más con FBA" valor={entero(mejorFba.length)} nota="O los rivales van con Prime" />
        <Cifra i={2} icono={ArrowLeftRight} etiqueta="En el canal que deja menos" valor={entero(cambiar.length)} tono={cambiar.length ? 'ambar' : 'verde'} nota="Cambiar de canal sumaría margen por unidad" />
        <Cifra i={3} icono={Coins} tono="verde" etiqueta="Margen extra si se cambian" valor={dinero(extra, 'EUR', 0)} nota="Por unidad, sumando una de cada producto" />
      </div>
      <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
        Se compara al <b className="text-[var(--ls-t1)]">precio de ganar la Buy Box</b>: FBA paga la tarifa de Amazon; FBM paga el envío propio que pongas en Ajustes. Sin el coste del producto o las comisiones no se compara. Es una estimación por unidad: no cuenta el almacenaje ni el flete hasta Amazon.
      </p>
      <Segmentado etiqueta="Qué ver" tamano="sm" valor={filtro} onCambio={(v) => { setFiltro(v); setPagina(1) }} opciones={[
        { id: 'cambiar', texto: 'Para cambiar de canal', cuenta: cambiar.length },
        { id: 'mejor_fbm', texto: 'Mejor FBM', cuenta: mejorFbm.length },
        { id: 'mejor_fba', texto: 'Mejor FBA', cuenta: mejorFba.length },
        { id: 'todos', texto: 'Todos', cuenta: evaluables.length },
      ]} />
      <div className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-[13px]">
            <thead className="bg-[var(--ls-sup2)] text-[11.5px] text-[var(--ls-t4)]">
              <tr className="border-b border-[var(--ls-linea)]">
                <th className="px-3 py-3 text-left font-medium">Producto</th>
                <th className="px-2 py-3 text-left font-medium">Hoy</th>
                <th className="px-2 py-3 text-left font-medium">Buy Box</th>
                <th className="px-2 py-3 text-right font-medium">Precio de ganar</th>
                <th className="px-2 py-3 text-right font-medium">Margen con FBA</th>
                <th className="px-2 py-3 text-right font-medium">Margen con FBM</th>
                <th className="px-3 py-3 text-left font-medium">Mejor</th>
              </tr>
            </thead>
            <tbody>
              {enPantalla.map((f) => (
                <tr key={`${f.connectionId}|${f.mkt}|${f.sku}`} className="border-b border-[var(--ls-linea)] last:border-b-0">
                  <td className="max-w-[340px] px-3 py-2">
                    <span className="flex min-w-0 items-center gap-3">
                      <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={38} redondeo={7} />
                      <span className="min-w-0">
                        <span className="block truncate text-[var(--ls-t1)]" title={f.titulo ?? undefined}>{f.titulo ?? f.sku}</span>
                        <span className="block truncate font-mono text-[11px] text-[var(--ls-t4)]">{bandera(f.mkt)} {f.asin} · {f.sku}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-2"><Pastilla tono={f.canal === 'FBA' ? 'cian' : 'violeta'}>{f.canal}</Pastilla></td>
                  <td className="px-2 py-2"><EstadoBuyBox f={f} /></td>
                  <td className="px-2 py-2 text-right tabular-nums">{dinero(f.precioGanar ?? f.precioBuybox ?? f.precio, f.moneda)}</td>
                  <td className={cx('px-2 py-2 text-right tabular-nums', f.mejorCanal === 'FBA' ? 'font-semibold text-[var(--ls-e-cian)]' : 'text-[var(--ls-t3)]')} style={{ color: (f.margenFba ?? 0) < 0 ? 'var(--ls-e-rojo)' : undefined }} title={f.mejorCanal === 'FBA' ? 'El canal recomendado' : undefined}>{dinero(f.margenFba, f.moneda)}</td>
                  <td className={cx('px-2 py-2 text-right tabular-nums', f.mejorCanal === 'FBM' ? 'font-semibold text-[var(--ls-e-violeta)]' : 'text-[var(--ls-t3)]')} style={{ color: (f.margenFbm ?? 0) < 0 ? 'var(--ls-e-rojo)' : undefined }} title={f.mejorCanal === 'FBM' ? 'El canal recomendado' : undefined}>{dinero(f.margenFbm, f.moneda)}</td>
                  <td className="max-w-[300px] px-3 py-2">
                    <span className="flex flex-col items-start gap-1">
                      <Pastilla tono={f.mejorCanal === 'FBM' ? 'violeta' : 'cian'}>{f.mejorCanal}{!f.fbmPuedeGanar && f.mejorCanal === 'FBA' ? ' · rivales con Prime' : ''}</Pastilla>
                      <span className="text-[11.5px] leading-[1.35] text-[var(--ls-t3)]">{legible(f.canalTexto)}</span>
                    </span>
                  </td>
                </tr>
              ))}
              {enPantalla.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-[var(--ls-t4)]">Nada en esta vista. Hace falta el coste del producto y las comisiones (llegan con la primera lectura).</td></tr>}
            </tbody>
          </table>
        </div>
        {lista.length > enPantalla.length && <div className="border-t border-[var(--ls-linea)] p-3 text-center"><Boton variante="fantasma" onClick={() => setPagina((p) => p + 1)}>Ver más</Boton></div>}
      </div>
    </div>
  )
}

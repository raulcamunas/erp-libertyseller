'use client'

import { useMemo } from 'react'
import { Hourglass, Lock } from 'lucide-react'
import type { RemesaDePanel } from '@/lib/fba/datos'
import { dineroDeEnvio } from '@/lib/fba/dinero-envio'
import type { TallaParada } from '@/lib/fba/fin-de-envio'
import { tallaDe } from '@/lib/fba/tallas'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { dinero as euros, entero, fecha } from '../formato'
import { ventasDeLinea } from './reglas'
import type { DineroDeEnvios } from './useDineroDeEnvios'

/**
 * LO QUE SOLO VE EL EQUIPO DE UN ENVÍO (18 dic 2026): el dinero aproximado (lo ingresado, el beneficio y lo que vale lo que queda) y las tallas que
 * llevan 60 días sin venderse. Al cliente no se le pinta ni se le pide (la ruta /api/fba/dinero es solo de agencia).
 *
 * El dinero es aproximado: lo vendido de cada referencia por su precio y su beneficio medios de los últimos 12 meses (lib/fba/dinero-envio.ts).
 */
export function PanelInternoEnvio({
  remesa,
  paradas,
  dinero,
  terminado,
}: {
  remesa: RemesaDePanel
  paradas: TallaParada[]
  dinero: DineroDeEnvios | null
  terminado: boolean
}) {
  const d = useMemo(
    () =>
      dinero?.porSku
        ? dineroDeEnvio(
            remesa.lineas.map((l) => ({ sku: l.sku, vendidas: ventasDeLinea(l).ventas, quedanVendibles: l.quedanVendibles })),
            dinero.porSku
          )
        : null,
    [remesa.lineas, dinero?.porSku]
  )
  const moneda = dinero?.moneda ?? 'EUR'
  const vendidas = remesa.lineas.reduce((s, l) => s + Math.max(0, ventasDeLinea(l).ventas), 0)
  const unidadesParadas = paradas.reduce((s, l) => s + l.quedan, 0)
  const nombreDeTalla = (sku: string) => {
    const l = remesa.lineas.find((x) => x.sku === sku)
    return tallaDe(sku, l?.variante) ?? sku
  }

  return (
    <section
      aria-label="Solo lo ve el equipo"
      className="rounded-[14px] border border-dashed border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-4 py-3"
    >
      <div className="flex items-center gap-2 text-[11.5px] font-medium text-[var(--ls-t4)]">
        <Lock className="h-3 w-3" aria-hidden />
        Solo lo ve el equipo
        {dinero?.desde && <span className="font-normal">· precios y beneficio medios de cada referencia desde el {fecha(dinero.desde)}</span>}
      </div>

      {dinero && (
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          {dinero.cargando && !d ? (
            <p className="col-span-full text-[12.5px] text-[var(--ls-t3)]">Calculando el dinero de este envío…</p>
          ) : dinero.error && !d ? (
            <p className="col-span-full text-[12.5px]" style={{ color: COLOR_ESTADO.ambar }}>
              {dinero.error}
            </p>
          ) : d ? (
            <>
              <Cifra rotulo="Ingresado" valor={euros(d.ingresado, moneda)} sub={`${entero(vendidas)} vendidas, con IVA`} />
              <Cifra
                rotulo="Beneficio"
                valor={d.cobertura > 0 ? euros(d.beneficio, moneda) : '—'}
                sub={
                  d.cobertura === 0
                    ? 'sin coste puesto'
                    : d.cobertura < 0.95
                      ? `solo del ${Math.round(d.cobertura * 100)} % vendido con coste`
                      : vendidas > 0
                        ? `${euros(d.beneficio / vendidas, moneda, 2)} por unidad`
                        : 'nada vendido aún'
                }
                aviso={d.cobertura > 0 && d.cobertura < 0.95}
              />
              <Cifra rotulo={terminado ? 'Valen las sueltas' : 'Vale lo que queda'} valor={euros(d.quedaAPrecio, moneda)} sub="a precio de venta" />
              <Cifra rotulo="Lo que queda, a coste" valor={euros(d.quedaACoste, moneda)} sub={d.sinPrecio > 0 ? `${entero(d.sinPrecio)} ud sin vender nunca` : 'lo que costó'} />
            </>
          ) : null}
        </div>
      )}

      {paradas.length > 0 && (
        <div className="mt-3 border-t border-[var(--ls-linea)] pt-2">
          <p className="flex items-center gap-1.5 text-[12.5px] text-[var(--ls-t2)]">
            <Hourglass className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.ambar }} aria-hidden />
            <b className="font-semibold text-[var(--ls-t1)]">{entero(unidadesParadas)}</b> en tallas paradas (60 días o más sin venderse en ningún envío, o que Amazon
            ya no tiene)
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {paradas.slice(0, 18).map((p) => (
              <li
                key={p.sku}
                title={`${p.sku}${p.ultimaVenta ? ` · última venta el ${fecha(p.ultimaVenta)}` : ' · no se ha vendido nunca'}`}
                className="rounded-[8px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 py-[3px] text-[12px] text-[var(--ls-t2)]"
              >
                <b className="font-semibold text-[var(--ls-t1)]">{nombreDeTalla(p.sku)}</b> · {entero(p.quedan)} ud ·{' '}
                {p.diasParada === null ? 'Amazon no tiene' : `${entero(p.diasParada)} d`}
              </li>
            ))}
            {paradas.length > 18 && <li className="px-1 py-[3px] text-[12px] text-[var(--ls-t4)]">y {paradas.length - 18} más</li>}
          </ul>
        </div>
      )}
    </section>
  )
}

function Cifra({ rotulo, valor, sub, aviso = false }: { rotulo: string; valor: string; sub: string; aviso?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-[11.5px] font-medium text-[var(--ls-t3)]">{rotulo}</div>
      <div className="text-[18px] font-semibold leading-[1.2] tracking-[-0.02em] text-[var(--ls-t1)] tabular-nums">{valor}</div>
      <div className="truncate text-[11.5px] text-[var(--ls-t4)]" style={aviso ? { color: COLOR_ESTADO.ambar } : undefined}>
        {sub}
      </div>
    </div>
  )
}

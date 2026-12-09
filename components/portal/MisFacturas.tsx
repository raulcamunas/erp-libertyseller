'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, ExternalLink, Loader2, Receipt } from 'lucide-react'
import { CabeceraDeModulo, EstadoVacio, Insignia } from '@/components/ui-ls'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { NOMBRE_DEL_ESTADO, type EstadoFactura, type FacturaPortal } from '@/lib/portal/logica'

const TONO: Record<EstadoFactura, TonoEstado> = { pagada: 'verde', pendiente: 'ambar', vencida: 'rojo', parcial: 'azul' }

const dinero = (n: number, moneda: string) => {
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' } as Intl.NumberFormatOptions).format(n)
  } catch {
    return `${n.toFixed(2)} ${moneda}`
  }
}
const fecha = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const mesDe = (iso: string) => {
  const t = new Date(`${iso.slice(0, 7)}-15T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

interface Respuesta {
  facturas: FacturaPortal[]
  resumen: { pendiente: Record<string, number>; vencidas: number; total: number }
}

/** «MIS FACTURAS»: las facturas de Liberty Seller a un CLIENTE (portal, migración 384), la más nueva arriba, por meses, con su estado y el PDF */
export function MisFacturas() {
  const [datos, setDatos] = useState<Respuesta | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/portal/facturas', { cache: 'no-store' })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as Respuesta & { error?: string }
        if (!r.ok) throw new Error(j.error || 'No se han podido leer las facturas.')
        setDatos(j)
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  const porMes = useMemo(() => {
    const grupos: Array<{ mes: string; facturas: FacturaPortal[] }> = []
    for (const f of datos?.facturas ?? []) {
      const mes = f.fecha.slice(0, 7)
      const g = grupos[grupos.length - 1]
      if (g && g.mes === mes) g.facturas.push(f)
      else grupos.push({ mes, facturas: [f] })
    }
    return grupos
  }, [datos])

  const pendientes = Object.entries(datos?.resumen.pendiente ?? {})
  const mesActual = new Date().toISOString().slice(0, 7)

  return (
    <div className="mx-auto w-full max-w-[1000px]">
      <CabeceraDeModulo icono={Receipt} titulo="Mis facturas" subtitulo="Las facturas de Liberty Seller, con lo que está pagado y lo pendiente. Toca una para ver el PDF." acento="marca" />
      {error && <p className="mb-4 text-[13px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
      {!datos && !error ? (
        <div className="flex items-center gap-2 py-16 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando tus facturas…
        </div>
      ) : datos && datos.facturas.length === 0 ? (
        <EstadoVacio icono={Receipt} titulo="Todavía no hay facturas" descripcion="Cuando Liberty Seller te emita la primera, aparecerá aquí." acento="marca" />
      ) : datos ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Resumen etiqueta="Pendiente de pago" valor={pendientes.length ? pendientes.map(([m, n]) => dinero(n, m)).join(' · ') : dinero(0, 'EUR')} tono={pendientes.length ? 'ambar' : 'verde'} />
            <Resumen etiqueta="Vencidas" valor={String(datos.resumen.vencidas)} tono={datos.resumen.vencidas ? 'rojo' : 'gris'} />
            <Resumen etiqueta="Facturas" valor={String(datos.resumen.total)} tono="gris" />
          </div>
          {porMes.map((g) => (
            <section key={g.mes}>
              <h2 className="mb-2 flex items-center gap-2 px-1 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t3)]">
                {mesDe(g.mes)}
                {g.mes === mesActual && <Insignia tono="naranja" tamano="sm">Este mes</Insignia>}
              </h2>
              <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
                {g.facturas.map((f) => {
                  const url = `/api/portal/facturas/pdf?id=${encodeURIComponent(f.id)}&n=${encodeURIComponent(f.numero)}`
                  return (
                    <div key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--ls-linea)] px-4 py-3.5 last:border-b-0">
                      <span className="h-9 w-[3px] shrink-0 rounded-full" style={{ background: COLOR_ESTADO[TONO[f.estado]] }} />
                      <a href={url} target="_blank" rel="noopener" className="min-w-[180px] flex-1 hover:underline">
                        <span className="block text-[14.5px] font-semibold text-[var(--ls-t1)]">{f.numero}</span>
                        <span className="block text-[12.5px] text-[var(--ls-t3)]">
                          {fecha(f.fecha)}
                          {f.estado !== 'pagada' && f.vence ? ` · vence el ${fecha(f.vence)}` : ''}
                        </span>
                      </a>
                      <span className="text-right">
                        <span className="block text-[14.5px] font-semibold tabular-nums text-[var(--ls-t1)]">{dinero(f.total, f.moneda)}</span>
                        {f.estado !== 'pagada' && f.pendiente > 0 && f.pendiente < f.total - 0.004 && <span className="block text-[12px] tabular-nums text-[var(--ls-t3)]">Falta {dinero(f.pendiente, f.moneda)}</span>}
                      </span>
                      <Insignia tono={TONO[f.estado]}>{NOMBRE_DEL_ESTADO[f.estado]}</Insignia>
                      <span className="flex items-center gap-1">
                        <a href={url} target="_blank" rel="noopener" title="Ver el PDF" aria-label={`Ver el PDF de la factura ${f.numero}`} className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
                          <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                        <a href={`${url}&descargar=1`} title="Descargar el PDF" aria-label={`Descargar el PDF de la factura ${f.numero}`} className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
                          <Download className="h-4 w-4" aria-hidden />
                        </a>
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Resumen({ etiqueta, valor, tono }: { etiqueta: string; valor: string; tono: TonoEstado }) {
  return (
    <div className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3.5">
      <p className="text-[12px] font-medium text-[var(--ls-t3)]">{etiqueta}</p>
      <p className="mt-1 text-[20px] font-semibold tabular-nums" style={{ color: tono === 'gris' ? 'var(--ls-t1)' : COLOR_ESTADO[tono] }}>
        {valor}
      </p>
    </div>
  )
}

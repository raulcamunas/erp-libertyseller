'use client'

import Link from 'next/link'
import { MotionConfig, motion } from 'framer-motion'
import { CalendarRange, PackageCheck, Truck } from 'lucide-react'
import { mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { columnaDeSalida, type AgendaRemesas, type ColumnaAgenda, type SalidaDeAgenda } from '@/lib/fba/hoy-cliente'
import { entero, fechaCorta } from '../formato'
import { cx } from '../comun/ui'

/**
 * LA AGENDA DE ENVÍOS DE TODOS LOS CLIENTES (arriba del panel de clientes de Remesas, 16 dic 2026): cuándo tiene que salir el próximo envío
 * de cada uno, en cuatro columnas (ya · esta semana · la que viene · más adelante), y lo que va llegando a Amazon. Cada tarjeta abre el «Hoy»
 * del cliente. Los datos los calcula `panelRemesas` (lib/fba/panel-clientes.ts) con la memoria de 3 min del resumen global.
 */

const RUTA = '/dashboard/remesas'

const COLUMNAS: Array<{ id: ColumnaAgenda; texto: string; color: string }> = [
  { id: 'ya', texto: 'Tiene que salir ya', color: COLOR_ESTADO.rojo },
  { id: 'semana', texto: 'Esta semana', color: COLOR_ESTADO.ambar },
  { id: 'siguiente', texto: 'La semana que viene', color: 'var(--ls-mod-remesas)' },
  { id: 'despues', texto: 'Más adelante', color: COLOR_ESTADO.verde },
]

const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

function Avatar({ nombre, emoji, color }: { nombre: string; emoji: string | null; color: string }) {
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-[14px] font-semibold" style={{ background: mezcla(color, 14), color }}>
      {emoji || iniciales(nombre)}
    </span>
  )
}

export function AgendaDeEnvios({ agenda, hoy }: { agenda: AgendaRemesas; hoy: string }) {
  const porColumna = new Map<ColumnaAgenda, SalidaDeAgenda[]>(COLUMNAS.map((c) => [c.id, []]))
  for (const s of agenda.salidas) porColumna.get(columnaDeSalida(s.salirAntesDe, hoy))!.push(s)
  const llegadas = agenda.llegadas.slice(0, 8)
  if (agenda.salidas.length === 0 && llegadas.length === 0) return null

  return (
    <MotionConfig reducedMotion="user">
      <section aria-label="Agenda de envíos" className="min-w-0 overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
        <div className="flex flex-wrap items-end justify-between gap-2 px-4 pt-4 sm:px-5">
          <div className="flex items-start gap-2.5">
            <span className="mt-[1px] grid h-7 w-7 place-items-center rounded-[9px]" style={{ background: mezcla('var(--ls-mod-remesas)', 14), color: 'var(--ls-mod-remesas)' }}>
              <CalendarRange className="h-[15px] w-[15px]" aria-hidden />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--ls-t1)]">Agenda de envíos</h2>
              <p className="mt-0.5 text-[12px] text-[var(--ls-t3)]">Cuándo tiene que salir el próximo envío de cada cliente. Pulsa uno para ver su día.</p>
            </div>
          </div>
          <p className="text-[12px] text-[var(--ls-t3)]">
            {entero(agenda.salidas.length)} por preparar · {entero(agenda.llegadas.length)} de camino
          </p>
        </div>

        {/* Las cuatro columnas: en el móvil se deslizan de lado */}
        <div className="ls-sin-barra mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:px-5 lg:grid lg:grid-cols-4 lg:overflow-visible">
          {COLUMNAS.map((c, ci) => {
            const lista = porColumna.get(c.id) ?? []
            const unidades = lista.reduce((s, x) => s + x.unidades, 0)
            return (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: ci * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="flex w-[78vw] max-w-[300px] shrink-0 snap-start flex-col rounded-[14px] border p-2.5 lg:w-auto lg:max-w-none"
                style={{ borderColor: lista.length ? mezcla(c.color, 30) : 'var(--ls-linea)', background: lista.length ? mezcla(c.color, 5) : 'var(--ls-sup2)' }}
              >
                <div className="flex items-center justify-between gap-2 px-1 pb-2">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ls-t1)]">
                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                    {c.texto}
                  </span>
                  <span className="text-[11.5px] tabular-nums text-[var(--ls-t3)]">
                    {lista.length ? `${lista.length} · ${entero(unidades)} uds.` : '—'}
                  </span>
                </div>
                <ul className="flex flex-col gap-1.5">
                  {lista.length === 0 && <li className="px-1 py-3 text-center text-[12px] text-[var(--ls-t4)]">Nada</li>}
                  {lista.map((s, i) => (
                    <motion.li key={s.clienteId} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: 0.15 + ci * 0.06 + i * 0.04 }}>
                      <Link
                        href={`${RUTA}?vista=cliente&cliente=${encodeURIComponent(s.clienteId)}&seccion=hoy`}
                        className="flex min-w-0 items-center gap-2.5 rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2.5 py-2 transition-[border-color,transform] hover:-translate-y-px hover:border-[var(--ls-linea2)]"
                      >
                        <Avatar nombre={s.nombre} emoji={s.emoji} color={c.color} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-[var(--ls-t1)]">{s.nombre}</span>
                          <span className="block truncate text-[11.5px] text-[var(--ls-t3)]">
                            {entero(s.unidades)} uds. · antes del {fechaCorta(s.salirAntesDe, hoy)}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full px-2 py-[2px] text-[11px] font-semibold tabular-nums" style={{ color: c.color, background: mezcla(c.color, 13) }}>
                          {s.dias < 0 ? `${-s.dias} d tarde` : s.dias === 0 ? 'Hoy' : `${s.dias} d`}
                        </span>
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            )
          })}
        </div>

        {llegadas.length > 0 && (
          <div className="border-t border-[var(--ls-linea)] px-4 py-3 sm:px-5">
            <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ls-t2)]">
              <Truck className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
              Llegando a Amazon
            </p>
            <div className="ls-sin-barra flex gap-2 overflow-x-auto pb-1">
              {llegadas.map((e, i) => {
                const pct = e.unidades > 0 ? Math.min(1, e.recibidas / e.unidades) : 0
                return (
                  <motion.div key={e.remesaId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: 0.3 + i * 0.04 }} className="shrink-0">
                    <Link
                      href={`${RUTA}?vista=cliente&cliente=${encodeURIComponent(e.clienteId)}&seccion=envios&remesa=${encodeURIComponent(e.remesaId)}`}
                      className={cx('block w-[220px] rounded-[12px] border bg-[var(--ls-sup2)] px-3 py-2 transition-colors hover:border-[var(--ls-linea2)]', e.dudoso ? 'border-[color-mix(in_srgb,var(--ls-e-ambar)_40%,transparent)]' : 'border-[var(--ls-linea)]')}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[12.5px] font-medium text-[var(--ls-t1)]">{e.nombre}</span>
                        <span className="shrink-0 text-[11px] font-semibold" style={{ color: e.dudoso ? COLOR_ESTADO.ambar : COLOR_ESTADO.azul }}>
                          {e.dudoso ? 'Revisar' : e.dias == null ? '—' : e.dias < 0 ? 'Con retraso' : e.dias === 0 ? 'Hoy' : `en ${e.dias} d`}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--ls-t3)]">{e.envio}</span>
                      <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-[var(--ls-linea)]">
                        <motion.span
                          className="block h-full rounded-full"
                          style={{ width: `${Math.max(4, pct * 100)}%`, background: COLOR_ESTADO.azul, transformOrigin: 'left' }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 0.6, delay: 0.4 + i * 0.04 }}
                        />
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-[10.5px] text-[var(--ls-t4)]">
                        <PackageCheck className="h-3 w-3" aria-hidden />
                        {entero(e.recibidas)} de {entero(e.unidades)} recibidas
                      </span>
                    </Link>
                  </motion.div>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </MotionConfig>
  )
}

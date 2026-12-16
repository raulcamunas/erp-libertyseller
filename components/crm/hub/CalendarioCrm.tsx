'use client'

import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { BOTON } from '@/lib/estilo/denso'
import { toMadrid } from '@/lib/timezone'
import type { CrmClient, CrmClientWithDetails } from '@/lib/types/crm'
import { eventosDelCalendario, semanasDelMes, type EventoDelCalendario } from '@/lib/crm/tabla'
import { coloresDeFase } from './TablaCrm'
import { IconoDePagina } from './notion'

/**
 * EL CALENDARIO DEL CRM, COMO EL DE NOTION: cada cliente en su «fecha de llamar», como una tarjetita con su icono de página y el filo del color de su estado. Un clic abre la ficha. Quien puede mover
 * un cliente arrastra su próximo paso a otro día y se guarda la fecha nueva (como en Notion).
 */

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MAX_POR_DIA = 4

function hoyEnMadrid(): string {
  const d = toMadrid(new Date())
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function CalendarioCrm({
  clientes,
  puedeMover,
  onAbrir,
  onGuardar,
}: {
  clientes: readonly CrmClientWithDetails[]
  puedeMover: boolean
  onAbrir: (id: string) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
}) {
  const hoy = hoyEnMadrid()
  const [mes, setMes] = useState(() => ({ anio: Number(hoy.slice(0, 4)), mes0: Number(hoy.slice(5, 7)) - 1 }))
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [sobre, setSobre] = useState<string | null>(null)

  const eventos = useMemo(() => eventosDelCalendario(clientes), [clientes])
  const porDia = useMemo(() => {
    const m = new Map<string, EventoDelCalendario[]>()
    for (const e of eventos) m.set(e.dia, [...(m.get(e.dia) ?? []), e])
    return m
  }, [eventos])
  const semanas = useMemo(() => semanasDelMes(mes.anio, mes.mes0), [mes])
  const porId = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes])
  const sinFecha = useMemo(() => clientes.filter((c) => c.stage !== 'ganado' && c.stage !== 'perdido' && !c.next_action_date).length, [clientes])

  const mover = (delta: number) => setMes((m) => {
    const d = new Date(Date.UTC(m.anio, m.mes0 + delta, 1))
    return { anio: d.getUTCFullYear(), mes0: d.getUTCMonth() }
  })
  const prefijoMes = `${mes.anio}-${String(mes.mes0 + 1).padStart(2, '0')}`

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 px-1 py-2">
        <h2 className="text-[16px] font-semibold capitalize text-[var(--ls-t1)]">{format(new Date(Date.UTC(mes.anio, mes.mes0, 15)), 'MMMM yyyy', { locale: es })}</h2>
        <span className="flex-1" />
        {sinFecha > 0 && <span className="hidden text-[11px] text-[var(--ls-t4)] sm:inline">{sinFecha === 1 ? '1 abierto sin fecha' : `${sinFecha} abiertos sin fecha`}</span>}
        <button type="button" className={BOTON.icono} onClick={() => mover(-1)} aria-label="Mes anterior">
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <button type="button" className={`${BOTON.chip}`} onClick={() => setMes({ anio: Number(hoy.slice(0, 4)), mes0: Number(hoy.slice(5, 7)) - 1 })}>
          Hoy
        </button>
        <button type="button" className={BOTON.icono} onClick={() => mover(1)} aria-label="Mes siguiente">
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid shrink-0 grid-cols-7 border-b border-t border-[var(--ls-linea)]">
        {DIAS.map((d) => (
          <span key={d} className="px-2 py-1.5 text-right text-[12px] text-[var(--ls-t3)]">
            {d}
          </span>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 overflow-y-auto" style={{ gridTemplateRows: `repeat(${semanas.length}, minmax(104px, 1fr))` }}>
        {semanas.map((semana) => (
          <div key={semana[0]} className="grid grid-cols-7">
            {semana.map((dia) => {
              const lista = porDia.get(dia) ?? []
              const desplegado = abiertos.has(dia)
              const visibles = desplegado ? lista : lista.slice(0, MAX_POR_DIA)
              const fuera = !dia.startsWith(prefijoMes)
              return (
                <div
                  key={dia}
                  data-dia={dia}
                  onDragOver={(e) => {
                    if (!puedeMover) return
                    e.preventDefault()
                    setSobre(dia)
                  }}
                  onDragLeave={() => setSobre((s) => (s === dia ? null : s))}
                  onDrop={(e) => {
                    e.preventDefault()
                    setSobre(null)
                    const id = e.dataTransfer.getData('text/crm-cliente')
                    const c = porId.get(id)
                    if (c && c.next_action_date?.slice(0, 10) !== dia) void onGuardar(c, { next_action_date: dia })
                  }}
                  className={`min-w-0 border-b border-r border-[var(--ls-linea)] p-1 ${fuera ? 'bg-[var(--ls-sup)] opacity-70' : ''} ${sobre === dia ? '!bg-[var(--ls-acc-suave)]' : ''}`}
                >
                  <div className="mb-1 flex items-center justify-end px-0.5">
                    <span
                      className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1 text-[12.5px] tabular-nums ${dia === hoy ? 'font-semibold text-white' : fuera ? 'text-[var(--ls-t4)]' : 'text-[var(--ls-t2)]'}`}
                      style={dia === hoy ? { backgroundColor: '#EB5757' } : undefined}
                    >
                      {Number(dia.slice(8, 10))}
                    </span>
                  </div>
                  <div className="flex flex-col gap-[3px]">
                    {visibles.map((e) => (
                      <button
                        key={e.clientId}
                        type="button"
                        draggable={puedeMover}
                        onDragStart={(ev) => {
                          ev.dataTransfer.setData('text/crm-cliente', e.clientId)
                          ev.dataTransfer.effectAllowed = 'move'
                        }}
                        onClick={() => onAbrir(e.clientId)}
                        title={`${e.titulo}${e.detalle ? ` · ${e.detalle}` : ''}`}
                        className="flex w-full min-w-0 items-center gap-1 rounded-[5px] bg-[var(--ls-sup2)] px-1.5 py-[3px] text-left text-[12px] text-[var(--ls-t1)] shadow-[0_0_0_1px_var(--ls-linea),0_1px_2px_rgba(0,0,0,0.2)] hover:bg-[var(--ls-sup3)]"
                        style={{ boxShadow: `inset 2px 0 0 ${coloresDeFase(e.stage).punto}, 0 0 0 1px var(--ls-linea)` }}
                      >
                        <IconoDePagina className="!h-3 !w-3" />
                        <span className="truncate font-medium">{e.titulo}</span>
                      </button>
                    ))}
                    {lista.length > MAX_POR_DIA && (
                      <button
                        type="button"
                        onClick={() => setAbiertos((s) => {
                          const n = new Set(s)
                          if (n.has(dia)) n.delete(dia)
                          else n.add(dia)
                          return n
                        })}
                        className="px-1 text-left text-[10.5px] text-[var(--ls-t4)] hover:text-[var(--ls-t1)]"
                      >
                        {desplegado ? 'Ver menos' : `+${lista.length - MAX_POR_DIA} más`}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

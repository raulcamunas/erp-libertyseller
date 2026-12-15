'use client'

import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Paperclip, Video } from 'lucide-react'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import type { CalendarPerson } from '@/lib/types/appointments'
import { CRM_STAGE_DOTS, type CrmClient, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import { estadoDeLaAccion } from '@/lib/crm/lista'
import { ESTADO_EN_LA_TABLA, FASES_EN_ORDEN, enElGrupo, nombreDeLaFila, type GrupoDeLaTabla } from '@/lib/crm/tabla'
import { Persona } from './TablaCrm'

/**
 * EL TABLERO: una columna por estado y una tarjeta por cliente, en el orden en que vienen (el de la tabla). Quien puede mover arrastra la tarjeta a otra columna y cambia de estado,
 * con su «Deshacer». Pasar a «Perdido» arrastrando no pide motivo: para apuntarlo, «Descartar» en la ficha.
 */
export function TableroCrm({
  clientes,
  grupo,
  team,
  puedeMover,
  documentos,
  reuniones,
  ahora,
  onAbrir,
  onGuardar,
}: {
  clientes: readonly CrmClientWithDetails[]
  grupo: GrupoDeLaTabla
  team: CalendarPerson[]
  puedeMover: boolean
  documentos: ReadonlyMap<string, number>
  reuniones: ReadonlyMap<string, number>
  ahora: number
  onAbrir: (id: string) => void
  onGuardar: (c: CrmClientWithDetails, campos: Partial<CrmClient>) => Promise<boolean>
}) {
  const [sobre, setSobre] = useState<CrmStage | null>(null)
  // «Nuevo» solo sale si hay alguno: los clientes entran normalmente ya en seguimiento
  const columnas = useMemo(() => FASES_EN_ORDEN.filter((f) => enElGrupo(f, grupo) && (f !== 'nuevo' || clientes.some((c) => c.stage === 'nuevo'))), [grupo, clientes])
  const porFase = useMemo(() => {
    const m = new Map<CrmStage, CrmClientWithDetails[]>()
    for (const c of clientes) m.set(c.stage, [...(m.get(c.stage) ?? []), c])
    return m
  }, [clientes])
  const porId = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes])
  const duenos = useMemo(() => new Map(team.map((p) => [p.id, p])), [team])

  return (
    <div className="flex min-h-0 flex-1 gap-2 overflow-x-auto pb-1">
      {columnas.map((fase) => {
        const lista = porFase.get(fase) ?? []
        return (
          <div
            key={fase}
            onDragOver={(e) => {
              if (!puedeMover) return
              e.preventDefault()
              setSobre(fase)
            }}
            onDragLeave={() => setSobre((s) => (s === fase ? null : s))}
            onDrop={(e) => {
              e.preventDefault()
              setSobre(null)
              const c = porId.get(e.dataTransfer.getData('text/crm-cliente'))
              if (c && c.stage !== fase) void onGuardar(c, { stage: fase })
            }}
            className={`flex min-h-0 w-[264px] shrink-0 flex-col rounded-[6px] border bg-[var(--ls-sup)] ${sobre === fase ? 'border-[var(--ls-acc-graf)]' : 'border-[var(--ls-linea)]'}`}
          >
            <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--ls-linea)] px-2.5 py-1.5">
              <span className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: CRM_STAGE_DOTS[fase] }} />
              <span className="text-[12px] font-semibold text-[var(--ls-t1)]">{ESTADO_EN_LA_TABLA[fase]}</span>
              <span className="text-[11px] tabular-nums text-[var(--ls-t4)]">{lista.length}</span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5">
              {lista.map((c) => {
                const { titulo, persona } = nombreDeLaFila(c)
                const estado = c.stage === 'ganado' || c.stage === 'perdido' ? null : estadoDeLaAccion(c.next_action_date, ahora)
                const docs = documentos.get(c.id) ?? 0
                const reus = reuniones.get(c.id) ?? 0
                return (
                  <button
                    key={c.id}
                    type="button"
                    draggable={puedeMover}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/crm-cliente', c.id)
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                    onClick={() => onAbrir(c.id)}
                    className="flex flex-col gap-1 rounded-[6px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2 text-left hover:border-[var(--ls-linea2)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] font-semibold text-[var(--ls-t1)]">{titulo}</span>
                      {persona && <span className="block truncate text-[11px] text-[var(--ls-t4)]">{persona}</span>}
                    </span>
                    {c.next_action && <span className="line-clamp-2 text-[11.5px] leading-[1.35] text-[var(--ls-t2)]">{c.next_action}</span>}
                    <span className="flex items-center gap-2 text-[11px] text-[var(--ls-t4)]">
                      {c.next_action_date && (
                        <span className="tabular-nums" style={{ color: estado === 'vencida' ? COLOR_ESTADO.rojo : estado === 'hoy' ? COLOR_ESTADO.naranja : undefined }}>
                          {format(new Date(`${c.next_action_date.slice(0, 10)}T12:00:00Z`), 'd MMM', { locale: es })}
                        </span>
                      )}
                      {docs > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Paperclip className="h-2.5 w-2.5" />
                          {docs}
                        </span>
                      )}
                      {reus > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Video className="h-2.5 w-2.5" />
                          {reus}
                        </span>
                      )}
                      <span className="flex-1" />
                      {c.owner_id && duenos.get(c.owner_id) && <Persona p={duenos.get(c.owner_id)} pequena />}
                    </span>
                  </button>
                )
              })}
              {lista.length === 0 && <p className="px-1 py-3 text-center text-[11px] text-[var(--ls-t4)]">Vacío</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

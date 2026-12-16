'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { Paperclip, Video } from 'lucide-react'
import type { CalendarPerson } from '@/lib/types/appointments'
import type { CrmClient, CrmClientWithDetails, CrmStage } from '@/lib/types/crm'
import { estadoDeLaAccion } from '@/lib/crm/lista'
import { FASES_EN_ORDEN, enElGrupo, nombreDeLaFila, type GrupoDeLaTabla } from '@/lib/crm/tabla'
import { coloresDeFase } from './TablaCrm'
import { EtiquetaDeFase, fechaLarga, IconoDePagina, PersonaNotion } from './notion'

/**
 * EL TABLERO, COMO EL DE NOTION: una columna por estado (con su etiqueta y su color de fondo) y una tarjeta por cliente, en el orden en que vienen (el de la tabla). Quien puede mover arrastra la tarjeta a otra columna y cambia de estado,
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
  const [arrastrando, setArrastrando] = useState<string | null>(null)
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
    <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-1 pt-1">
      {columnas.map((fase) => {
        const lista = porFase.get(fase) ?? []
        const { fondo } = coloresDeFase(fase)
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
              setArrastrando(null)
              const c = porId.get(e.dataTransfer.getData('text/crm-cliente'))
              if (c && c.stage !== fase) void onGuardar(c, { stage: fase })
            }}
            className="flex min-h-0 w-[272px] shrink-0 flex-col rounded-[10px]"
            style={{ background: `color-mix(in srgb, ${fondo} ${sobre === fase ? 55 : 28}%, transparent)`, boxShadow: sobre === fase ? `inset 0 0 0 1.5px ${coloresDeFase(fase).punto}` : undefined, transition: 'background .15s, box-shadow .15s' }}
          >
            <div className="flex shrink-0 items-center gap-2 px-2.5 pb-1.5 pt-2.5">
              <EtiquetaDeFase stage={fase} />
              <span className="text-[13px] tabular-nums text-[var(--ls-t3)]">{lista.length}</span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
              {lista.map((c, i) => {
                const { titulo, persona } = nombreDeLaFila(c)
                const estado = c.stage === 'ganado' || c.stage === 'perdido' ? null : estadoDeLaAccion(c.next_action_date, ahora)
                const docs = documentos.get(c.id) ?? 0
                const reus = reuniones.get(c.id) ?? 0
                const lleva = c.owner_id ? duenos.get(c.owner_id) : null
                return (
                  <button
                    key={c.id}
                    type="button"
                    draggable={puedeMover}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/crm-cliente', c.id)
                      e.dataTransfer.effectAllowed = 'move'
                      setArrastrando(c.id)
                    }}
                    onDragEnd={() => setArrastrando(null)}
                    onClick={() => onAbrir(c.id)}
                    className="crm-tarjeta flex flex-col gap-1.5 rounded-[8px] bg-[var(--ls-sup2)] px-2.5 py-2 text-left shadow-[0_0_0_1px_var(--ls-linea),0_2px_4px_rgba(0,0,0,0.18)] hover:bg-[var(--ls-sup3)]"
                    style={{ '--crm-retraso': `${Math.min(i, 14) * 22}ms`, opacity: arrastrando === c.id ? 0.4 : undefined } as CSSProperties}
                  >
                    <span className="flex min-w-0 items-start gap-1.5">
                      <IconoDePagina className="mt-[2px]" />
                      <span className="min-w-0 text-[13.5px] font-medium leading-[1.3] text-[var(--ls-t1)]">
                        {titulo}
                        {persona && <span className="font-normal text-[var(--ls-t3)]"> - {persona}</span>}
                      </span>
                    </span>
                    {c.next_action && <span className="line-clamp-3 text-[12.5px] leading-[1.4] text-[var(--ls-t2)]">{c.next_action}</span>}
                    {c.next_action_date && (
                      <span className="text-[12px] text-[var(--ls-t3)]" style={{ color: estado === 'vencida' ? 'var(--nt-rojo-punto)' : estado === 'hoy' ? 'var(--nt-naranja-punto)' : undefined }}>
                        {fechaLarga(c.next_action_date)}
                      </span>
                    )}
                    {(lleva || docs > 0 || reus > 0) && (
                      <span className="flex items-center gap-2 text-[12px] text-[var(--ls-t3)]">
                        {lleva && <PersonaNotion p={lleva} />}
                        <span className="flex-1" />
                        {docs > 0 && (
                          <span className="inline-flex items-center gap-0.5" title="Documentos">
                            <Paperclip className="h-3 w-3" />
                            {docs}
                          </span>
                        )}
                        {reus > 0 && (
                          <span className="inline-flex items-center gap-0.5" title="Reuniones">
                            <Video className="h-3 w-3" />
                            {reus}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                )
              })}
              {lista.length === 0 && <p className="px-1 py-3 text-center text-[12px] text-[var(--ls-t4)]">Sin clientes</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

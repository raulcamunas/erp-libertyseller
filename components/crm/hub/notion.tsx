'use client'

import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { FileText } from 'lucide-react'
import { colorForAgent, type CalendarPerson } from '@/lib/types/appointments'
import type { CrmClientWithDetails, CrmStage } from '@/lib/types/crm'
import { iniciales } from '@/lib/crm/lista'
import { ESTADO_EN_LA_TABLA } from '@/lib/crm/tabla'

/**
 * LAS PIEZAS DE NOTION DEL CRM.
 * =============================
 * El CRM se lee como la base LEADS de Notion que llevaba el equipo: la etiqueta de estado con los colores de Notion (Caído en rojo, Listo en verde, En progreso en azul…),
 * el icono de página delante del nombre, la persona con su redondel y la fecha escrita entera («12 de enero de 2027»). Los colores salen de app/globals.css (--nt-*), que
 * tiene su versión clara.
 */

export type ColorNotion = 'gris' | 'marron' | 'naranja' | 'amarillo' | 'verde' | 'azul' | 'morado' | 'rosa' | 'rojo'

/** El color de cada fase, el mismo que tenía su estado en Notion: Caído → rojo, Contrato firmado → morado, Listo → verde, En progreso → azul, Llamar más adelante → marrón */
export const COLOR_DE_FASE: Record<CrmStage, ColorNotion> = {
  nuevo: 'gris',
  seguimiento: 'marron',
  propuesta_enviada: 'azul',
  revision_propuesta: 'naranja',
  negociacion: 'verde',
  ganado: 'morado',
  perdido: 'rojo',
}

export const fondoNotion = (c: ColorNotion) => `var(--nt-${c})`
export const puntoNotion = (c: ColorNotion) => `var(--nt-${c}-punto)`

/** La etiqueta de estado de Notion: fondo apagado, punto vivo y texto claro */
export function EtiquetaDeFase({ stage, grande = false }: { stage: CrmStage; grande?: boolean }) {
  const c = COLOR_DE_FASE[stage]
  return (
    <span
      className={`inline-flex max-w-full items-center gap-[5px] whitespace-nowrap rounded-full pl-[7px] pr-[8px] font-medium leading-none ${grande ? 'h-[22px] text-[13px]' : 'h-[20px] text-[12.5px]'}`}
      style={{ background: fondoNotion(c), color: 'var(--nt-texto)' }}
    >
      <span className="h-[6px] w-[6px] shrink-0 rounded-full" style={{ backgroundColor: puntoNotion(c) }} />
      <span className="truncate">{ESTADO_EN_LA_TABLA[stage]}</span>
    </span>
  )
}

/** El redondel de una persona, como en Notion: inicial sobre su color y el nombre al lado */
export function PersonaNotion({ p, sinNombre = false, vacio = '' }: { p: CalendarPerson | null | undefined; sinNombre?: boolean; vacio?: string }) {
  if (!p) return vacio ? <span className="text-[var(--ls-t4)]">{vacio}</span> : null
  const nombre = p.full_name || p.email || '?'
  return (
    <span className="inline-flex min-w-0 items-center gap-[6px]" title={nombre}>
      <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white" style={{ backgroundColor: colorForAgent(p.id, p.calendar_color) }}>
        {iniciales(nombre).slice(0, 1)}
      </span>
      {!sinNombre && <span className="truncate text-[var(--ls-t1)]">{nombre}</span>}
    </span>
  )
}

/** El icono de página que Notion pone delante de cada fila */
export const IconoDePagina = ({ className = '' }: { className?: string }) => <FileText className={`h-[15px] w-[15px] shrink-0 text-[var(--ls-t3)] ${className}`} strokeWidth={1.6} />

/** «12 de enero de 2027», como la escribe Notion */
export const fechaLarga = (dia: string) => format(new Date(`${dia.slice(0, 10)}T12:00:00Z`), "d 'de' MMMM 'de' yyyy", { locale: es })

/** El comercial que trajo al cliente: el de su cita. Los que se dieron de alta a mano no tienen */
export const comercialQueLoTrajo = (c: CrmClientWithDetails): CalendarPerson | null => c.appointment?.comercial ?? null

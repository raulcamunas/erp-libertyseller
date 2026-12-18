'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Archive, CheckCircle2, CircleDashed, Clock, PackageCheck, PackageOpen, PackageX, TrendingUp, Truck, XCircle } from 'lucide-react'
import { Insignia } from '@/components/ui-ls'
import type { TonoEstado } from '@/lib/estilo/denso'
import type { RemesaDePanel } from '@/lib/fba/datos'
import { ESTADO_INBOUND_TEXTO } from '@/lib/fba/inbound-estados'
import { ESTADOS_AMAZON_MALOS, estaEnlazada } from '@/lib/fba/vista'

/**
 * EL ESTADO REAL DE UN ENVÍO, PARA PINTARLO.
 *
 * Lo dice Amazon, no el ERP. Tres casos que se leen distinto:
 *   · sin número de envío  → no es una avería: nunca se enlazó con Amazon;
 *   · con número y un error → lo que contestó Amazon, no un genérico;
 *   · con número y estado   → el estado, en cristiano.
 *
 * API
 *   visualDeEstado(remesa) → { texto, tono, Icono, icono, titulo, enMarcha }   (`icono` como nodo, por compatibilidad)
 *   <InsigniaAmazon remesa tamano? />                                        la insignia del kit
 */

export interface VisualEstado {
  texto: string
  tono: TonoEstado
  Icono: LucideIcon
  /** El mismo glifo como nodo (h-3), para quien lo pinta a mano */
  icono: ReactNode
  titulo?: string
  /** Algo está pasando ahora (de camino, recibiendo) */
  enMarcha: boolean
}

function v(texto: string, tono: TonoEstado, Icono: LucideIcon, titulo?: string, enMarcha = false): VisualEstado {
  return { texto, tono, Icono, icono: <Icono className="h-3 w-3" />, titulo, enMarcha }
}

export function visualDeEstado(r: Pick<RemesaDePanel, 'referenciaEnvio' | 'estadoAmazon' | 'seguimientoError'>): VisualEstado {
  if (!estaEnlazada(r)) return v('Sin enlazar', 'gris', CircleDashed, 'No tiene número de envío FBA: no se puede seguir en Amazon')
  if (r.seguimientoError) return v('Amazon no lo reconoce', 'rojo', AlertTriangle, r.seguimientoError)
  const e = r.estadoAmazon
  if (!e) return v('Sin consultar', 'gris', Clock, 'Todavía no se ha preguntado a Amazon por este envío')
  if (ESTADOS_AMAZON_MALOS.includes(e)) return v(ESTADO_INBOUND_TEXTO[e]?.texto ?? e, 'rojo', XCircle)
  switch (e) {
    case 'CLOSED':
      return v('Recibido', 'verde', CheckCircle2, 'Amazon ha terminado de recibirlo')
    case 'RECEIVING':
      return v('Recibiendo', 'cian', PackageOpen, 'Amazon está contando y colocando las unidades', true)
    case 'CHECKED_IN':
      return v('Registrado', 'cian', PackageCheck, 'Ha llegado y Amazon lo ha registrado; falta contar las unidades', true)
    case 'DELIVERED':
      return v('Entregado', 'azul', PackageCheck, 'Ha llegado al centro de Amazon; falta registrarlo', true)
    case 'SHIPPED':
    case 'IN_TRANSIT':
      return v('En tránsito', 'azul', Truck, 'De camino al centro de Amazon', true)
    default:
      return v(ESTADO_INBOUND_TEXTO[e]?.texto ?? e, 'ambar', Clock)
  }
}

/**
 * EN QUÉ PUNTO DE SU VIDA ESTÁ UN ENVÍO QUE AMAZON YA HA RECIBIDO (18 dic 2026). «Cerrado» (la palabra de Amazon) no decía nada: casi todos lo están.
 * Vendiéndose → Terminado (solo le quedan unas sueltas: fin-de-envio.ts) → Agotado. Mientras va de camino o se recibe, manda el estado de Amazon.
 */
export type EtapaDeEnvio = 'vendiendose' | 'terminado' | 'agotado'

export function etapaDeEnvio(quedan: number, terminado: boolean): EtapaDeEnvio {
  return quedan <= 0 ? 'agotado' : terminado ? 'terminado' : 'vendiendose'
}

const VISUAL_ETAPA: Record<EtapaDeEnvio, VisualEstado> = {
  vendiendose: v('Vendiéndose', 'verde', TrendingUp, 'Amazon ya lo ha recibido entero y se está vendiendo'),
  terminado: v('Terminado', 'gris', Archive, 'Ya solo le quedan unas sueltas que no se van a vender desde este envío'),
  agotado: v('Agotado', 'gris', PackageX, 'Se ha vendido entero'),
}

/** El estado de Amazon o, si ya lo ha recibido entero (y sin errores), la etapa */
export function visualConEtapa(r: Pick<RemesaDePanel, 'referenciaEnvio' | 'estadoAmazon' | 'seguimientoError'>, etapa?: EtapaDeEnvio | null): VisualEstado {
  const e = visualDeEstado(r)
  return etapa && estaEnlazada(r) && !r.seguimientoError && r.estadoAmazon === 'CLOSED' ? VISUAL_ETAPA[etapa] : e
}

export function InsigniaAmazon({
  remesa,
  etapa,
  className,
  tamano = 'sm',
}: {
  remesa: Pick<RemesaDePanel, 'referenciaEnvio' | 'estadoAmazon' | 'seguimientoError'>
  /** Si se da, un envío ya recibido dice su etapa (Vendiéndose, Terminado, Agotado) en vez de «Recibido» */
  etapa?: EtapaDeEnvio | null
  className?: string
  tamano?: 'sm' | 'md'
}) {
  const e = visualConEtapa(remesa, etapa)
  return (
    <Insignia tono={e.tono} icono={e.Icono} title={e.titulo} tamano={tamano} className={className}>
      {e.texto}
    </Insignia>
  )
}

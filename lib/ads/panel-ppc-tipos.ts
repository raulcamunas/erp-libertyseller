/**
 * PPC · «TODOS LOS CLIENTES» (la pantalla de inicio del módulo): lo que viaja del servidor (lib/ads/panel-clientes.ts) a la pantalla de baldosas
 * (components/marketing-test/bento/PanelTodos.tsx). Sin nada del servidor: lo importan los dos lados. Todo en euros (lo de otras monedas, pasado con el cambio del día).
 */

export type TonoAviso = 'rojo' | 'ambar'
export interface AvisoPpc { texto: string; tono: TonoAviso }

export interface SumaPpc { gasto: number; ventas: number; pedidos: number; clics: number; impresiones: number }

/** Un día de la serie de 14 (los 7 anteriores y los 7 hasta ayer) */
export interface DiaPpc { fecha: string; gasto: number; ventas: number }

export interface ClientePpc {
  id: string
  nombre: string
  emoji: string | null
  /** Abre el módulo en este cliente */
  href: string
  /** Sus países con lo de los últimos 7 días (para las banderas y su desglose) */
  paises: Array<{ pais: string; gasto: number; ventas: number }>
  /** Monedas que no son el euro (USD, GBP…): se avisa de que se han pasado a euros */
  otraMoneda: string[]
  responsable: { id: string; nombre: string } | null
  /** Sponsored Products: los 7 días hasta ayer y los 7 anteriores */
  ahora: SumaPpc
  antes: SumaPpc
  serie: DiaPpc[]
  /** El ACoS objetivo de sus productos anunciados (la media; 25 si no tienen) */
  acosObjetivo: number
  /** Gasto en publicidad (Products + Brands y Display) entre las ventas totales de los productos anunciados, 7 días */
  tacos: number | null
  tacosObjetivo: number | null
  /** Brands y Display, 7 días (null: no tiene ninguna) */
  sbsd: { gasto: number; ventas: number; campanas: number } | null
  /** Hoy (hora de cada país): lo gastado frente a la suma de presupuestos y cuántas campañas se han quedado sin presupuesto */
  hoy: { gasto: number; presupuesto: number; sinPresupuesto: number; activas: number; pausadas: number } | null
  /** En qué tipo de campaña se va el gasto (7 días); «OTRAS» las que no siguen la nomenclatura */
  roles: Array<{ rol: string; gasto: number; ventas: number }>
  /** Los productos que más gastan (7 días) */
  top: Array<{ asin: string; nombre: string; pais: string; gasto: number; ventas: number }>
  agente: { estado: string; cambios7: number } | null
  aviso: AvisoPpc | null
  masAvisos: AvisoPpc[]
  sinDatos: string | null
}

export interface PanelPpc {
  clientes: ClientePpc[]
  total: { ahora: SumaPpc; antes: SumaPpc; serie: DiaPpc[]; hoy: { gasto: number; presupuesto: number; sinPresupuesto: number } | null; tacos: number | null; conAviso: number; cambiosAgente: number }
}
